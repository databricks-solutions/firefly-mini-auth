/**
 * Create and seed the Unity Catalog tables the dashboard flow needs. Idempotent.
 *
 *   pnpm db:seed:uc
 *
 * Creates (in the same catalog.schema as UC_SALES_TABLE, default pwaf_dev.gold):
 *   - agg_sales(tenant_id, sum_sales)         — the per-tenant aggregate the app reads
 *   - tenant_master(tenant_id, tenant_name,   — UC-native tenant->SP map, so a UC row
 *       tenant_sp_client_id)                    filter can enforce per-tenant access
 *                                               (UC copy of the Lakebase tenant_master).
 *   - a row-filter function (UC_ROW_FILTER_FUNCTION, default <schema>.tenant_row_filter),
 *       applied to agg_sales so each tenant SP reads only its own rows: it maps
 *       current_user() (the SP's client id) -> tenant_id via tenant_master.
 *
 * Runs as the ADMIN service principal via the WIF chain (Vercel OIDC -> admin SP
 * token) against SQL_WAREHOUSE_ID, so the admin SP needs CREATE on the catalog +
 * schema and a running/serverless warehouse. tenant_id / tenant_sp_client_id
 * values must match the Lakebase tenant_master (see seed-lakebase.ts).
 */
import {
  StatementStatus_State,
  type StatementExecutionClient,
} from "@databricks/sdk-statementexecution/v1";
import { adminStatementClient, loadTenants, requireEnv } from "./_lakebase";

const SALES_TABLE = process.env.UC_SALES_TABLE;

// Optional override for the row-filter function; defaults to <schema>.tenant_row_filter.
const ROW_FILTER_FUNCTION = process.env.UC_ROW_FILTER_FUNCTION;

// Tenant identity (id / name / SP client id) comes from the TENANTS env var.
const TENANTS = loadTenants();

// Demo fact data per tenant_id
// Tenants absent here are seeded with 0.
const DEMO_SALES: Record<string, string> = {
  tenant1: "1256430.75",
  tenant2: "984210.50",
};

const TERMINAL = new Set<string>([
  StatementStatus_State.SUCCEEDED,
  StatementStatus_State.FAILED,
  StatementStatus_State.CANCELED,
  StatementStatus_State.CLOSED,
]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** SQL single-quote escape for string literals. */
const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** Run a statement to completion, polling past a cold-warehouse start. */
async function run(client: StatementExecutionClient, statement: string): Promise<void> {
  let res = await client.executeStatement({
    warehouseId: requireEnv("SQL_WAREHOUSE_ID"),
    statement,
    waitTimeout: "30s",
    onWaitTimeout: "CONTINUE", // keep running server-side; we poll below
  });

  while (res.status?.state && !TERMINAL.has(res.status.state)) {
    await sleep(2000);
    res = await client.getStatementResult({ statementId: res.statementId });
  }

  if (res.status?.state !== StatementStatus_State.SUCCEEDED) {
    const detail = res.status?.error?.message ?? `state=${res.status?.state ?? "unknown"}`;
    throw new Error(`Statement failed (${detail}):\n  ${statement}`);
  }
}

async function main() {
  const parts = SALES_TABLE!.split(".");
  if (parts.length !== 3) {
    throw new Error(
      `UC_SALES_TABLE must be fully qualified as catalog.schema.table (got "${SALES_TABLE}")`,
    );
  }
  const schemaFqn = `${parts[0]}.${parts[1]}`;
  const tenantTable = `${schemaFqn}.tenant_master`;
  const filterFn = ROW_FILTER_FUNCTION ?? `${schemaFqn}.tenant_row_filter`;

  // INSERT OVERWRITE fully replaces the demo rows, so re-running is idempotent.
  const salesValues = TENANTS.map(
    (t) => `(${lit(t.tenantId)}, ${DEMO_SALES[t.tenantId] ?? "0"})`,
  ).join(", ");
  const tenantValues = TENANTS.map(
    (t) => `(${lit(t.tenantId)}, ${lit(t.tenantName)}, ${lit(t.tenantSpClientId)})`,
  ).join(", ");

  const client = await adminStatementClient();

  await run(client, `CREATE SCHEMA IF NOT EXISTS ${schemaFqn}`);

  await run(
    client,
    `CREATE TABLE IF NOT EXISTS ${SALES_TABLE} (tenant_id STRING, sum_sales DECIMAL(18, 2))`,
  );

  // Detach any existing row filter before rewriting rows and replacing the
  // function. SET ROW FILTER errors if one is already attached, and a function
  // can't be replaced while a filter references it. DROP errors when no filter
  // exists (expected on the first run), so tolerate that.
  try {
    await run(client, `ALTER TABLE ${SALES_TABLE} DROP ROW FILTER`);
  } catch {
    // no row filter attached yet — fine
  }

  await run(client, `INSERT OVERWRITE ${SALES_TABLE} VALUES ${salesValues}`);

  await run(
    client,
    `CREATE TABLE IF NOT EXISTS ${tenantTable} ` +
      `(tenant_id STRING, tenant_name STRING, tenant_sp_client_id STRING)`,
  );
  await run(client, `INSERT OVERWRITE ${tenantTable} VALUES ${tenantValues}`);

  // Row-level security: each tenant SP may read only its own rows.
  await run(
    client,
    `CREATE OR REPLACE FUNCTION ${filterFn}(row_tenant_id STRING)\n` +
      `RETURN EXISTS (\n` +
      `  SELECT 1 FROM ${tenantTable} m\n` +
      `  WHERE m.tenant_sp_client_id = current_user()\n` +
      `    AND m.tenant_id = row_tenant_id\n` +
      `)`,
  );
  await run(client, `ALTER TABLE ${SALES_TABLE} SET ROW FILTER ${filterFn} ON (tenant_id)`);

  console.log(`Seeded ${TENANTS.length} tenants:`);
  console.log(`  ${SALES_TABLE}:`);
  for (const t of TENANTS) console.log(`    ${t.tenantId} -> ${DEMO_SALES[t.tenantId] ?? "0"}`);
  console.log(`  ${tenantTable}:`);
  for (const t of TENANTS) {
    console.log(`    ${t.tenantId} -> ${t.tenantName} (${t.tenantSpClientId})`);
  }
  console.log(`  row filter: ${filterFn} on ${SALES_TABLE}(tenant_id)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
