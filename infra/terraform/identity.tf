# 3 service principals: firefly-mini-{admin,tenant1,tenant2}.
resource "databricks_service_principal" "sp" {
  provider     = databricks.account
  for_each     = var.service_principals
  display_name = each.value.display_name
}

# 2 groups: firefly-mini-app, firefly-mini-tenants.
resource "databricks_group" "grp" {
  provider     = databricks.account
  for_each     = var.groups
  display_name = each.value.display_name
}

# Membership: admin SP -> app group; tenant SPs -> tenants group.
resource "databricks_group_member" "membership" {
  provider  = databricks.account
  for_each  = var.service_principals
  group_id  = databricks_group.grp[each.value.group].id
  member_id = databricks_service_principal.sp[each.key].id
}

# Assign the two GROUPS to the existing workspace (account plane). USER = member,
# not admin. SPs inherit access via membership, so onboarding a new SP is just a
# group add. This only ADDS the account group to the workspace — the actual
# entitlement checkboxes are set by databricks_entitlements below.
resource "databricks_mws_permission_assignment" "workspace_access" {
  provider     = databricks.account
  for_each     = var.groups
  workspace_id = var.databricks_workspace_id
  principal_id = databricks_group.grp[each.key].id
  permissions  = ["USER"]
}

# Grant both requested entitlements to each group: Workspace Access
# (workspace-access) + Databricks SQL Access (databricks-sql-access). Entitlements
# are workspace-scoped, so this uses the WORKSPACE provider and must run after the
# group is assigned to the workspace above. UC/Lakebase authority still comes from
# grants + the superuser role, not from these entitlements.
resource "databricks_entitlements" "group_entitlements" {
  provider              = databricks.workspace
  for_each              = var.groups
  group_id              = databricks_group.grp[each.key].id
  workspace_access      = true
  databricks_sql_access = true

  depends_on = [databricks_mws_permission_assignment.workspace_access]
}
