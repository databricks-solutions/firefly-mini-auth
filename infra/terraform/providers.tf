# Two provider instances: identity/federation/workspace-assignment are ACCOUNT
# operations; catalog/grants/Lakebase are WORKSPACE operations. Splitting them is
# the mechanical reason bundles can't do the account half — a bundle only ever
# authenticates to a workspace.
#
# Auth: prefer a CLI profile or env vars over inlining secrets here.
#   Account : DATABRICKS_HOST=https://accounts.cloud.databricks.com
#             DATABRICKS_ACCOUNT_ID=... + OAuth (M2M) or `databricks auth login`
#   Workspace: DATABRICKS_HOST=https://<ws>.cloud.databricks.com + a workspace token/OAuth
# See https://registry.terraform.io/providers/databricks/databricks/latest/docs

provider "databricks" {
  alias      = "account"
  host       = var.databricks_account_host
  account_id = var.databricks_account_id
  profile    = var.databricks_account_profile
}

provider "databricks" {
  alias   = "workspace"
  host    = var.databricks_workspace_host
  profile = var.databricks_workspace_profile
}
