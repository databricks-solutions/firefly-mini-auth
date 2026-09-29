# These feed the app's .env (see ../../.env.example) and the bundle vars
# (../bundle/databricks.yml). `application_id` is the SP's client ID — the value
# the app uses as ADMIN_SP_CLIENT_ID / LAKEBASE_USER and tenant_sp_client_id.

output "admin_sp_client_id" {
  description = "ADMIN_SP_CLIENT_ID and LAKEBASE_USER."
  value       = databricks_service_principal.sp["admin"].application_id
}

output "tenant_sp_client_ids" {
  description = "tenant_id -> SP client id (matches TENANTS[].tenantSpClientId)."
  value = {
    for k, sp in databricks_service_principal.sp : k => sp.application_id
    if k != "admin"
  }
}

output "group_names" {
  value = { for k, g in databricks_group.grp : k => g.display_name }
}

output "lakebase_endpoint" {
  description = "LAKEBASE_ENDPOINT resource path (fed to generateDatabaseCredential)."
  value       = local.lakebase_endpoint
}

output "lakebase_host" {
  description = "LAKEBASE_HOST — the default endpoint's Postgres host."
  value       = data.databricks_postgres_endpoint.primary.status.hosts.host
}

output "catalog_name" {
  value = databricks_catalog.pwaf_dev.name
}

output "sql_warehouse_id" {
  description = "SQL_WAREHOUSE_ID — the serverless warehouse the SPs run statements on."
  value       = data.databricks_sql_warehouse.default.id
}

output "federation_policy_subjects" {
  description = "Sanity-check against the Vercel OIDC federation setup in docs/end-to-end-flow.md."
  value       = { for k, p in databricks_service_principal_federation_policy.fp : k => p.oidc_policy.subject }
}
