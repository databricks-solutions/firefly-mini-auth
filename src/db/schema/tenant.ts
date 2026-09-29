import { pgTable, text, primaryKey } from "drizzle-orm/pg-core";

// App-owned tenant reference data (created by drizzle-kit, seeded by
// scripts/seed-lakebase.ts). Maps an end user's email to a tenant, and each
// tenant to its own service principal (which has its own WIF federation policy).

export const tenantMaster = pgTable("tenant_master", {
  tenantId: text("tenant_id").primaryKey(),
  tenantName: text("tenant_name").notNull(),
  tenantSpClientId: text("tenant_sp_client_id").notNull(),
});

export const userTenantRel = pgTable(
  "user_tenant_rel",
  {
    userEmail: text("user_email").notNull(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenantMaster.tenantId, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userEmail, t.tenantId] })],
);

export type TenantMaster = typeof tenantMaster.$inferSelect;
export type UserTenantRel = typeof userTenantRel.$inferSelect;
