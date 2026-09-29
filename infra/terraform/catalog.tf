# pwaf_dev catalog + grants. Workspace plane. Terraform OWNS these grants
# (authoritative) — do not also manage them from the bundle.

resource "databricks_catalog" "pwaf_dev" {
  provider = databricks.workspace
  name     = var.catalog_name
  comment  = "mini-auth sales aggregate (agg_sales) + UC-native tenant map."
  # force_destroy = true  # uncomment for throwaway dev catalogs only

  # We don't declare storage_root — the catalog uses the metastore's managed
  # storage. Without this, the metastore-assigned storage_root reads back as a
  # diff on a ForceNew attribute and Terraform would destroy+recreate the catalog
  # (and loop on every plan). Ignore it so managed storage stays provider-owned.
  lifecycle {
    ignore_changes = [storage_root]
  }
}

# app group -> Data Editor, tenants group -> Data Reader. `databricks_grants` is
# authoritative for this catalog: every principal that should have access must
# appear here, or its grants get removed on apply.
resource "databricks_grants" "pwaf_dev" {
  provider = databricks.workspace
  catalog  = databricks_catalog.pwaf_dev.name

  dynamic "grant" {
    for_each = var.groups
    content {
      principal  = grant.value.display_name
      privileges = grant.value.catalog_privileges
    }
  }

  depends_on = [databricks_group.grp] # groups must resolve as principals first
}
