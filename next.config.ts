import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Databricks SDK + postgres-js run on Node APIs; keep them out of the
  // client bundle. Server components/route handlers that touch them must
  // export `runtime = "nodejs"` (not Edge) — see src/lib/databricks/*.
  serverExternalPackages: [
    "postgres",
    "@databricks/sdk-core",
    "@databricks/sdk-postgres",
    "@databricks/sdk-statementexecution",
  ],
};

export default nextConfig;
