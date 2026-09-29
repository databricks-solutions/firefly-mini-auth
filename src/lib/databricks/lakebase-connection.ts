import "server-only";
import { env } from "@/lib/env";
import { getWorkloadToken } from "./workload-token";
import { exchangeForSp } from "./token-exchange";
import { postgresClient } from "./sdk-client";

// Refresh within 2 minutes of expiry (Databricks Lakebase guidance).
const SKEW_MS = 2 * 60_000;

interface CachedCredential {
  token: string;
  expiresAt: number;
}

let cached: CachedCredential | null = null;

/**
 * Best-effort epoch-ms extraction. The SDK types `expireTime` as a
 * Temporal.Instant, but be defensive about Date / string shapes too.
 */
function toEpochMs(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Date) return value.getTime();
  const maybe = value as { epochMilliseconds?: number };
  if (typeof maybe.epochMilliseconds === "number") return maybe.epochMilliseconds;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Mint (and cache) a Lakebase OAuth credential to use as the Postgres password.
 *
 * Chain: Vercel OIDC workload token -> admin SP token (WIF) ->
 * PostgresClient.generateDatabaseCredential(endpoint). This is the single
 * credential provider behind `db/index.ts`'s async `password` callback, so the
 * same connection serves both the Better-Auth store and tenant lookups.
 *
 * NOTE (alternative surfaced by the databricks-lakebase agent skill): the
 * official `@databricks/lakebase` package is a drop-in pg.Pool with automatic
 * token refresh for off-platform (Vercel) apps. We do NOT use it here because
 * its documented auth is token / M2M-secret / default-chain — not WIF — and it
 * ships from the AppKit repo. Revisit if it gains a custom-token provider that
 * accepts our WIF-exchanged bearer.
 */
export async function getLakebaseCredential(): Promise<string> {
  if (cached && Date.now() + SKEW_MS < cached.expiresAt) return cached.token;

  const subject = await getWorkloadToken();
  const adminToken = await exchangeForSp(env.adminSpClientId, subject);
  const credential = await postgresClient(adminToken).generateDatabaseCredential({
    endpoint: env.lakebase.endpoint,
  });

  if (!credential.token) {
    throw new Error(
      "Lakebase generateDatabaseCredential returned no token — check the " +
        "LAKEBASE_ENDPOINT resource path and the admin SP's Lakebase access.",
    );
  }

  cached = {
    token: credential.token,
    expiresAt: toEpochMs(credential.expireTime) ?? Date.now() + 3_600_000,
  };
  return cached.token;
}
