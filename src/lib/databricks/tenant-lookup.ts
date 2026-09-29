import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenantMaster, userTenantRel } from "@/db/schema/tenant";

export interface TenantInfo {
  tenantId: string;
  tenantName: string;
  tenantSpClientId: string;
}

/** Resolve the tenant (and its SP client id) mapped to an end user's email. */
export async function findTenantForUser(email: string): Promise<TenantInfo | null> {
  const rows = await db
    .select({
      tenantId: tenantMaster.tenantId,
      tenantName: tenantMaster.tenantName,
      tenantSpClientId: tenantMaster.tenantSpClientId,
    })
    .from(userTenantRel)
    .innerJoin(tenantMaster, eq(userTenantRel.tenantId, tenantMaster.tenantId))
    .where(eq(userTenantRel.userEmail, email))
    // A user can be mapped to multiple tenants (PK is (userEmail, tenantId));
    // order so limit(1) is deterministic rather than picking an arbitrary row.
    .orderBy(tenantMaster.tenantId)
    .limit(1);

  return rows[0] ?? null;
}
