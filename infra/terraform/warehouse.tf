# The workspace's default serverless SQL warehouse. Both seed-uc.ts (admin SP)
# and the runtime sales query (tenant SPs, sales-query.ts) execute statements
# here, so both groups need CAN_USE. We look it up by name — we don't create one.
data "databricks_sql_warehouse" "default" {
  provider = databricks.workspace
  name     = var.sql_warehouse_name
}

# Grant CAN_USE to the app + tenant groups on that warehouse.
#
# databricks_permissions is AUTHORITATIVE for the warehouse: any grant not listed
# here is removed on apply. The IS_OWNER and the admins CAN_MANAGE grant are
# managed implicitly by the provider (declaring `admins` errors), so we don't
# list them. We DO re-declare the built-in `users` CAN_USE that ships on the
# default warehouse and ADD our two groups — dropping `users` would revoke
# everyone else's access to the shared warehouse.
resource "databricks_permissions" "warehouse_usage" {
  provider        = databricks.workspace
  sql_endpoint_id = data.databricks_sql_warehouse.default.id

  access_control {
    group_name       = "users"
    permission_level = "CAN_USE"
  }
  dynamic "access_control" {
    for_each = var.groups
    content {
      group_name       = access_control.value.display_name
      permission_level = "CAN_USE"
    }
  }
}
