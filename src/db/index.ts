import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import { getLakebaseCredential } from "@/lib/databricks/lakebase-connection";
import * as schema from "./schema";

// Drizzle over Databricks Lakebase (Postgres). The password is a short-lived
// OAuth credential minted per NEW connection via the async `password` callback;
// `max_lifetime` recycles connections before the ~1h credential TTL so pooled
// connections re-authenticate with a fresh token. Node.js runtime only
// (TCP + the Databricks SDK are unavailable on the Edge runtime).
const client = postgres({
  host: env.lakebase.host,
  port: env.lakebase.port,
  database: env.lakebase.database,
  username: env.lakebase.user,
  ssl: "require",
  max: 5,
  idle_timeout: 30, // seconds
  max_lifetime: 50 * 60, // seconds — under the 1h token TTL
  connection: { search_path: env.lakebase.schema },
  // postgres-js calls this per new physical connection.
  password: getLakebaseCredential,
});

export const db = drizzle(client, { schema });
export { schema };
