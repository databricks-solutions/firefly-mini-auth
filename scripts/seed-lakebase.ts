/**
 * Seed tenant reference data (tenant_master + user_tenant_rel). Idempotent.
 *
 *   pnpm db:seed:lakebase
 *
 * All data comes from env (see .env.example): tenants from TENANTS, end-user ->
 * tenant mappings from TENANT_USERS. Each tenant's `tenantSpClientId` must be a
 * service principal with its OWN Databricks OAuth federation policy trusting the
 * Vercel OIDC issuer, plus SELECT on the Unity Catalog sales table for its rows.
 */
import postgres from "postgres";
import { buildDatabaseUrl, loadTenants, loadTenantUsers } from "./_lakebase";

const TENANTS = loadTenants();
const USERS = loadTenantUsers();

async function main() {
  const sql = postgres(await buildDatabaseUrl(), { max: 1 });
  try {
    for (const t of TENANTS) {
      await sql`
        INSERT INTO tenant_master (tenant_id, tenant_name, tenant_sp_client_id)
        VALUES (${t.tenantId}, ${t.tenantName}, ${t.tenantSpClientId})
        ON CONFLICT (tenant_id) DO UPDATE
          SET tenant_name = EXCLUDED.tenant_name,
              tenant_sp_client_id = EXCLUDED.tenant_sp_client_id
      `;
    }
    for (const u of USERS) {
      await sql`
        INSERT INTO user_tenant_rel (user_email, tenant_id)
        VALUES (${u.userEmail}, ${u.tenantId})
        ON CONFLICT (user_email, tenant_id) DO NOTHING
      `;
    }
    console.log(
      `Seeded ${TENANTS.length} tenants and ${USERS.length} user mappings.`,
    );
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
