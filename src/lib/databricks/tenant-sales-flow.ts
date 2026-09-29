import "server-only";
import { getWorkloadToken } from "./workload-token";
import { exchangeForSp } from "./token-exchange";
import { findTenantForUser } from "./tenant-lookup";
import { sumSales } from "./sales-query";

export class NoTenantError extends Error {
  constructor(email: string) {
    super(`No tenant is mapped to ${email}`);
    this.name = "NoTenantError";
  }
}

export interface TenantSales {
  tenantName: string;
  sumSales: number;
}

/**
 * End-to-end, on behalf of the application (never the end user in Databricks):
 *  1. Look up the user's tenant in Lakebase (the db connection authenticates as
 *     the admin SP via getLakebaseCredential()).
 *  2. Exchange the workload token for the TENANT SP token (WIF).
 *  3. Query gold.agg_sales as the tenant SP.
 */
export async function getTenantSales(email: string): Promise<TenantSales> {
  const tenant = await findTenantForUser(email);
  if (!tenant) throw new NoTenantError(email);

  const subject = await getWorkloadToken();
  const tenantToken = await exchangeForSp(tenant.tenantSpClientId, subject);
  const sales = await sumSales(tenantToken, tenant.tenantId);

  return { tenantName: tenant.tenantName, sumSales: sales.sumSales };
}
