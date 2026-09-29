import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";

// Load local env (Okta secrets, Lakebase coordinates, etc.).
config({ path: ".env.local" });

// DATABASE_URL is NOT a stored secret: for `db:push` it is built at run time
// from a freshly minted Lakebase credential by scripts/print-database-url.ts
// (see the `db:push` npm script). The token is valid ~1h — ample for a migration.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
