import "server-only";
import { StatementStatus_State } from "@databricks/sdk-statementexecution/v1";
import { env } from "@/lib/env";
import { statementClient } from "./sdk-client";
import type { ExchangedToken } from "./sp-token-cache";

export interface SalesResult {
  tenantId: string;
  sumSales: number;
}

/**
 * Read the tenant's aggregate sales from Unity Catalog via the SQL Statement
 * Execution API, authenticated as the TENANT service principal. The WIF binding
 * is the security boundary: a tenant SP token can only read its own rows.
 */
export async function sumSales(
  token: ExchangedToken,
  tenantId: string,
): Promise<SalesResult> {
  const response = await statementClient(token).executeStatement({
    warehouseId: env.sqlWarehouseId,
    statement: `SELECT tenant_id, sum_sales FROM ${env.ucSalesTable} WHERE tenant_id = :tid`,
    parameters: [{ name: "tid", value: tenantId, type: "STRING" }],
    waitTimeout: "30s",
    onWaitTimeout: "CANCEL",
  });

  const state = response.status?.state;
  if (state !== StatementStatus_State.SUCCEEDED) {
    const message = response.status?.error?.message ?? `state=${state ?? "unknown"}`;
    throw new Error(`Unity Catalog sales query did not succeed: ${message}`);
  }

  const row = response.result?.dataArray?.[0];
  // No row for this tenant -> report zero rather than failing the page.
  if (!row) return { tenantId, sumSales: 0 };

  return { tenantId, sumSales: Number(row[1] ?? 0) };
}
