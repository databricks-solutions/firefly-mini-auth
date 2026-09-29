# --- Databricks account / workspace (user supplies an EXISTING workspace) -----

variable "databricks_account_id" {
  type        = string
  description = "Databricks account ID (for account-level identity + federation)."
}

variable "databricks_account_host" {
  type        = string
  description = "Account console host."
  default     = "https://accounts.cloud.databricks.com"
}

variable "databricks_workspace_host" {
  type        = string
  description = "Existing workspace URL, e.g. https://<ws>.cloud.databricks.com."
}

variable "databricks_workspace_id" {
  type        = number
  description = "Numeric ID of the existing workspace (for SP→workspace assignment)."
}

# CLI profiles (~/.databrickscfg) — the two planes need different hosts, so plain
# DATABRICKS_* env vars can't serve both. Create them with:
#   databricks auth login --host https://accounts.cloud.databricks.com \
#     --account-id <id> --profile <account profile>
#   databricks auth login --host https://<ws>.cloud.databricks.com \
#     --profile <workspace profile>

variable "databricks_account_profile" {
  type        = string
  description = "CLI profile authenticated to the account console (accounts.cloud.databricks.com)."
  default     = "fireflymini-account"
}

variable "databricks_workspace_profile" {
  type        = string
  description = "CLI profile authenticated to the target workspace."
  default     = "fireflymini-ws"
}

# --- Vercel OIDC federation (must match docs/end-to-end-flow.md) --------------

variable "vercel_team" {
  type        = string
  description = "Vercel team slug — the <team> in issuer https://oidc.vercel.com/<team>."
}

variable "vercel_project" {
  type        = string
  description = "Vercel project name — the <project> in the OIDC subject."
  default     = "firefly-mini-auth"
}

variable "vercel_environments" {
  type        = list(string)
  description = "Vercel environments to trust. Each is a DISTINCT OIDC subject, so each needs its own policy. Trim to what you deploy."
  default     = ["production", "preview", "development"]
}

# --- Identity model -----------------------------------------------------------
# The 3 SPs and which group each belongs to. `role` drives the federation-policy
# fan-out and (for admin) the Lakebase superuser + catalog-editor wiring.

variable "service_principals" {
  type = map(object({
    display_name = string
    group        = string # key into var.groups
  }))
  default = {
    admin   = { display_name = "firefly-mini-admin", group = "app" }
    tenant1 = { display_name = "firefly-mini-tenant1", group = "tenants" }
    tenant2 = { display_name = "firefly-mini-tenant2", group = "tenants" }
  }
}

variable "groups" {
  type = map(object({
    display_name = string
    # UC privilege set granted on the catalog. "Data Editor"/"Data Reader" are
    # UI presets; Terraform needs them spelled out (see catalog.tf).
    catalog_privileges = list(string)
  }))
  default = {
    # Admin SP group: read + write + the CREATE privileges seed-uc.ts needs.
    app = {
      display_name       = "firefly-mini-app"
      catalog_privileges = ["USE_CATALOG", "USE_SCHEMA", "SELECT", "MODIFY", "CREATE_SCHEMA", "CREATE_TABLE", "CREATE_FUNCTION"]
    }
    # Tenant SPs group: read-only (row filter further narrows to own rows).
    tenants = {
      display_name       = "firefly-mini-tenants"
      catalog_privileges = ["USE_CATALOG", "USE_SCHEMA", "SELECT"]
    }
  }
}

# --- SQL warehouse ------------------------------------------------------------

variable "sql_warehouse_name" {
  type        = string
  description = "Name of the existing serverless SQL warehouse the SPs run statements on. Default is the one auto-created with a new workspace."
  default     = "Serverless Starter Warehouse"
}

# --- Unity Catalog ------------------------------------------------------------

variable "catalog_name" {
  type        = string
  description = "UC catalog for the sales aggregate (UC_SALES_TABLE = <catalog>.<schema>.agg_sales)."
  default     = "pwaf_dev"
}

# --- Lakebase (Autoscaling project) -------------------------------------------

variable "lakebase_project_name" {
  type    = string
  default = "firefly-mini-auth"
}

variable "lakebase_branch_name" {
  type    = string
  default = "production"
}

variable "lakebase_endpoint_name" {
  type    = string
  default = "primary"
}
