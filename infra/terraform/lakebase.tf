# Lakebase (Autoscaling) project + admin SP superuser. Workspace plane.
#
# New Lakebase instances are Autoscaling "projects" (as of 2026-03-12), NOT the
# older provisioned `databricks_database_instance`. Verified against
# databricks/databricks provider v1.135.0 and the "Typical Lakebase project setup
# with Terraform" doc:
#   https://docs.databricks.com/aws/en/oltp/projects/terraform-typical-project
#
# IMPORTANT: creating a project AUTO-PROVISIONS a default branch and a default
# read-write endpoint (confirmed via `databricks postgres list-branches` /
# `list-endpoints`). Their ids come from the project spec below:
#   - default branch   = spec.default_branch      (var.lakebase_branch_name)
#   - default endpoint = "primary", configured by spec.default_endpoint_settings
# So we do NOT create databricks_postgres_branch / _endpoint — that collides
# ("branch/endpoint already exists"). We only attach the superuser role to the
# auto-created branch and expose the endpoint path (see outputs.tf).

resource "databricks_postgres_project" "this" {
  provider   = databricks.workspace
  project_id = var.lakebase_project_name

  spec = {
    display_name = var.lakebase_project_name
    pg_version   = 17
    # Full resource path, not the bare branch id (API rejects "production").
    # Built from vars (can't self-reference this resource's own .name here).
    default_branch = "projects/${var.lakebase_project_name}/branches/${var.lakebase_branch_name}"
    default_endpoint_settings = {
      autoscaling_limit_min_cu = 0.5
      autoscaling_limit_max_cu = 4.0
      suspend_timeout_duration = "300s"
    }
  }
}

locals {
  # Resource path of the auto-created default branch (parent for the role).
  lakebase_branch   = "${databricks_postgres_project.this.name}/branches/${var.lakebase_branch_name}"
  lakebase_endpoint = "${local.lakebase_branch}/endpoints/${var.lakebase_endpoint_name}"
}

# Read the auto-created default endpoint to expose its Postgres host (LAKEBASE_HOST).
data "databricks_postgres_endpoint" "primary" {
  provider   = databricks.workspace
  name       = local.lakebase_endpoint
  depends_on = [databricks_postgres_project.this]
}

# Admin SP needs CAN_MANAGE on the project to operate it.
resource "databricks_permissions" "lakebase_admin" {
  provider = databricks.workspace
  # Short project_id, NOT the computed `.name` ("projects/<id>") — the permissions
  # API prepends "/database-projects/", so passing `.name` doubles the path.
  database_project_name = databricks_postgres_project.this.project_id

  access_control {
    service_principal_name = databricks_service_principal.sp["admin"].application_id
    permission_level       = "CAN_MANAGE"
  }
}

# Postgres role backed by the admin SP, granted DATABRICKS_SUPERUSER, on the
# auto-created default branch. membership_roles is replace-semantics: always
# include DATABRICKS_SUPERUSER.
resource "databricks_postgres_role" "admin_superuser" {
  provider = databricks.workspace
  role_id  = "firefly-mini-admin"
  parent   = local.lakebase_branch

  spec = {
    identity_type    = "SERVICE_PRINCIPAL"
    postgres_role    = databricks_service_principal.sp["admin"].application_id
    auth_method      = "LAKEBASE_OAUTH_V1"
    membership_roles = ["DATABRICKS_SUPERUSER"]
  }
}
