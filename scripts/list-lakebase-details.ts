/**
 * Discover the exact LAKEBASE_ENDPOINT resource path and LAKEBASE_HOST.
 *
 *   pnpm tsx scripts/list-lakebase-details.ts
 *
 * Walks your Lakebase projects -> branches -> endpoints using the same WIF
 * chain as `db:push` (Vercel OIDC -> admin SP token -> PostgresClient), and
 * prints each endpoint's resource name and connection host. Copy the pair for
 * the READ_WRITE endpoint into .env.local. Requires the admin SP to have access
 * to the Lakebase project.
 */
import { adminPostgresClient } from "./_lakebase";

async function main() {
  const pg = await adminPostgresClient();

  let found = 0;
  for await (const project of pg.listProjectsIter({})) {
    console.log(`\nproject: ${project.name}  (uid: ${project.uid ?? "?"})`);
    for await (const branch of pg.listBranchesIter({ parent: project.name })) {
      console.log(`  branch: ${branch.name}`);
      for await (const endpoint of pg.listEndpointsIter({ parent: branch.name })) {
        const hosts = endpoint.status?.hosts;
        const type = endpoint.status?.endpointType ?? "?";
        console.log(`    endpoint (${type}):`);
        console.log(`      LAKEBASE_ENDPOINT=${endpoint.name}`);
        console.log(`      LAKEBASE_HOST=${hosts?.host ?? "(no host — endpoint may be provisioning)"}`);
        if (hosts?.readWritePooledHost) {
          console.log(`      # pooled (optional): ${hosts.readWritePooledHost}`);
        }
        found++;
      }
    }
  }

  if (found === 0) {
    console.log(
      "\nNo endpoints found. Check that the admin SP can see the Lakebase " +
        "project, or create a compute endpoint on the branch.",
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
