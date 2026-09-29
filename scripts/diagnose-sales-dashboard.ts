/**
 * Throwaway diagnostic: replays getTenantSales() step-by-step for an email so
 * the failing hop is obvious. Usage:
 *
 *   pnpm tsx scripts/diagnose-sales-dashboard.ts <user-email>
 */
import postgres from "postgres";
import { getVercelOidcToken } from "@vercel/oidc";
import { newTokenCredentials, tokenProviderFn } from "@databricks/sdk-auth";
import {
  StatementExecutionClient,
  StatementStatus_State,
} from "@databricks/sdk-statementexecution/v1";
import { buildDatabaseUrl, exchangeForSp, requireEnv } from "./_lakebase";

const email = process.argv[2];
const TABLE = process.env.UC_SALES_TABLE;

async function main() {
  const host = requireEnv("DATABRICKS_HOST");

  console.log(`\n[1] Lakebase lookup for ${email} ...`);
  const sql = postgres(await buildDatabaseUrl(), { max: 1 });
  let tenant: { tenant_id: string; tenant_name: string; tenant_sp_client_id: string };
  try {
    const rows = await sql`
      SELECT t.tenant_id, t.tenant_name, t.tenant_sp_client_id
      FROM user_tenant_rel u
      JOIN tenant_master t ON t.tenant_id = u.tenant_id
      WHERE u.user_email = ${email}
    `;
    if (rows.length === 0) throw new Error(`no tenant mapped to ${email}`);
    tenant = rows[0] as typeof tenant;
    console.log(`    -> tenant_id=${tenant.tenant_id} name="${tenant.tenant_name}" sp=${tenant.tenant_sp_client_id}`);
  } finally {
    await sql.end();
  }

  console.log(`\n[2] Exchanging workload token for tenant SP ${tenant.tenant_sp_client_id} ...`);
  const subject = await getVercelOidcToken();
  const tenantToken = await exchangeForSp(host, tenant.tenant_sp_client_id, subject);
  console.log(`    -> got tenant SP token (len ${tenantToken.length})`);

  console.log(`\n[3] Querying ${TABLE} for tenant_id=${tenant.tenant_id} as tenant SP ...`);
  const client = new StatementExecutionClient({
    host,
    credentials: newTokenCredentials(
      "wif",
      tokenProviderFn(async () => ({ value: tenantToken })),
    ),
  });
  const res = await client.executeStatement({
    warehouseId: requireEnv("SQL_WAREHOUSE_ID"),
    statement: `SELECT current_user(), tenant_id, sum_sales FROM ${TABLE} WHERE tenant_id = :tid`,
    parameters: [{ name: "tid", value: tenant.tenant_id, type: "STRING" }],
    waitTimeout: "30s",
    onWaitTimeout: "CANCEL",
  });
  console.log(`    -> state=${res.status?.state}`);
  if (res.status?.state !== StatementStatus_State.SUCCEEDED) {
    console.log(`    -> error=${JSON.stringify(res.status?.error)}`);
  } else {
    console.log(`    -> rows=${JSON.stringify(res.result?.dataArray)}`);
  }
  console.log("\nDONE.");
}

main().catch((error) => {
  console.error("\nFAILED:", error);
  process.exit(1);
});
