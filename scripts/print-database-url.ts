/**
 * Prints a postgresql:// connection URL (with a freshly minted Lakebase
 * credential as the password) to stdout — nothing else — so it can be captured:
 *
 *   DATABASE_URL="$(tsx scripts/print-database-url.ts)" drizzle-kit push
 *
 * (this is exactly what `pnpm db:push` does).
 */
import { buildDatabaseUrl } from "./_lakebase";

buildDatabaseUrl()
  .then((url) => {
    process.stdout.write(url);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
