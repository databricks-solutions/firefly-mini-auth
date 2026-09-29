/**
 * Shared helper for local scripts (migrations, seeding).
 *
 * Deliberately self-contained — it does NOT import from `src/` because those
 * modules use `import "server-only"`, which throws outside the Next.js server
 * runtime. Scripts run under plain `tsx`.
 */
import { config } from "dotenv";
import { getVercelOidcToken } from "@vercel/oidc";
import {
  newTokenCredentials,
  tokenProviderFn,
  type Credentials,
} from "@databricks/sdk-auth";
import { PostgresClient } from "@databricks/sdk-postgres/v1";
import { StatementExecutionClient } from "@databricks/sdk-statementexecution/v1";

// `quiet: true` suppresses dotenv v17's "injected env" banner. print-database-url.ts
// writes ONLY the URL to stdout so `DATABASE_URL="$(...)"` captures it cleanly; the
// banner would otherwise be prepended to the URL and break drizzle-kit's URL parse.
config({ path: ".env.local", quiet: true });

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** A tenant in the registry (the TENANTS env var), shared by both seed scripts. */
export interface Tenant {
  tenantId: string;
  tenantName: string;
  tenantSpClientId: string;
}

/** An end-user -> tenant mapping (the TENANT_USERS env var). */
export interface TenantUser {
  userEmail: string;
  tenantId: string;
}

/** Parse an env var holding a non-empty JSON array; throws with a clear message. */
function parseJsonArrayEnv(name: string): unknown[] {
  const raw = requireEnv(name);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${name} must be valid JSON (a non-empty array)`);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(`${name} must be a non-empty JSON array`);
  }
  return parsed;
}

/**
 * Parse the tenant registry from the TENANTS env var — a JSON array of
 * { tenantId, tenantName, tenantSpClientId }. Single source of truth for both
 * the Lakebase and Unity Catalog seeders (no hard-coded tenant data in either).
 */
export function loadTenants(): Tenant[] {
  return parseJsonArrayEnv("TENANTS").map((entry, i) => {
    const { tenantId, tenantName, tenantSpClientId } = (entry ?? {}) as Partial<Tenant>;
    if (!tenantId || !tenantName || !tenantSpClientId) {
      throw new Error(
        `TENANTS[${i}] must have non-empty tenantId, tenantName, and tenantSpClientId`,
      );
    }
    return { tenantId, tenantName, tenantSpClientId };
  });
}

/**
 * Parse the end-user -> tenant mappings from the TENANT_USERS env var — a JSON
 * array of { userEmail, tenantId }. Consumed by the Lakebase seeder.
 */
export function loadTenantUsers(): TenantUser[] {
  return parseJsonArrayEnv("TENANT_USERS").map((entry, i) => {
    const { userEmail, tenantId } = (entry ?? {}) as Partial<TenantUser>;
    if (!userEmail || !tenantId) {
      throw new Error(`TENANT_USERS[${i}] must have non-empty userEmail and tenantId`);
    }
    return { userEmail, tenantId };
  });
}

export async function exchangeForSp(
  host: string,
  clientId: string,
  subject: string,
): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: subject,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    client_id: clientId,
    scope: "all-apis",
  });
  const res = await fetch(`${host}/oidc/v1/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    throw new Error(`WIF token exchange failed (${res.status}): ${await res.text()}`);
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

/**
 * Acquire admin-SP credentials via the WIF chain (Vercel OIDC workload token ->
 * admin SP token) and wrap them for the Databricks SDK. Shared by every
 * admin-authenticated client below.
 */
async function adminCredentials(): Promise<{ host: string; credentials: Credentials }> {
  const host = requireEnv("DATABRICKS_HOST");
  const subject = await getVercelOidcToken();
  const adminToken = await exchangeForSp(host, requireEnv("ADMIN_SP_CLIENT_ID"), subject);
  return {
    host,
    credentials: newTokenCredentials(
      "wif",
      tokenProviderFn(async () => ({ value: adminToken })),
    ),
  };
}

/**
 * Build a PostgresClient authenticated as the admin SP. Shared by the credential
 * mint and the endpoint-discovery script.
 */
export async function adminPostgresClient(): Promise<PostgresClient> {
  return new PostgresClient(await adminCredentials());
}

/** Build a StatementExecutionClient authenticated as the admin SP. */
export async function adminStatementClient(): Promise<StatementExecutionClient> {
  return new StatementExecutionClient(await adminCredentials());
}

/** Mint a Lakebase OAuth credential (admin SP) to use as the Postgres password. */
export async function mintLakebaseToken(): Promise<string> {
  const pg = await adminPostgresClient();
  const credential = await pg.generateDatabaseCredential({
    endpoint: requireEnv("LAKEBASE_ENDPOINT"),
  });
  if (!credential.token) throw new Error("generateDatabaseCredential returned no token");
  return credential.token;
}

/** Build a postgresql:// URL whose password is a freshly minted credential. */
export async function buildDatabaseUrl(): Promise<string> {
  const token = await mintLakebaseToken();
  const user = encodeURIComponent(requireEnv("LAKEBASE_USER"));
  const password = encodeURIComponent(token);
  const host = requireEnv("LAKEBASE_HOST");
  const port = process.env.LAKEBASE_PORT ?? "5432";
  const database = process.env.LAKEBASE_DATABASE ?? "databricks_postgres";
  const schema = process.env.LAKEBASE_SCHEMA ?? "public";
  const options = encodeURIComponent(`-c search_path=${schema}`);
  return `postgresql://${user}:${password}@${host}:${port}/${database}?sslmode=require&options=${options}`;
}
