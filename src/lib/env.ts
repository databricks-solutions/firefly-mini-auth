import "server-only";

/**
 * Typed, fail-fast accessor for server-side environment variables.
 *
 * Note: VERCEL_OIDC_TOKEN is intentionally NOT read here — it is obtained via
 * getVercelOidcToken() in `databricks/workload-token.ts`, and DATABASE_URL is
 * only used by drizzle-kit at migration time (built from a minted credential).
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export const env = {
  // Databricks workspace
  databricksHost: required("DATABRICKS_HOST"),
  adminSpClientId: required("ADMIN_SP_CLIENT_ID"),
  sqlWarehouseId: required("SQL_WAREHOUSE_ID"),
  ucSalesTable: required("UC_SALES_TABLE"),

  // Lakebase
  lakebase: {
    endpoint: required("LAKEBASE_ENDPOINT"),
    host: required("LAKEBASE_HOST"),
    port: Number(optional("LAKEBASE_PORT", "5432")),
    database: optional("LAKEBASE_DATABASE", "databricks_postgres"),
    user: required("LAKEBASE_USER"),
    schema: optional("LAKEBASE_SCHEMA", "public"),
  },

  // Okta (end-user IdP)
  oktaClientId: required("OKTA_CLIENT_ID"),
  oktaClientSecret: required("OKTA_CLIENT_SECRET"),
  oktaIssuer: required("OKTA_ISSUER"),

  // Better-Auth
  betterAuthSecret: required("BETTER_AUTH_SECRET"),
  betterAuthUrl: optional("BETTER_AUTH_URL", "http://localhost:3000"),
} as const;
