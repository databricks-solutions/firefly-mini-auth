# One OAuth federation policy per (service principal × Vercel environment).
# Databricks subjects don't support wildcards and each Vercel environment is a
# distinct subject, so this is a full cross-product. Mirrors the Vercel OIDC
# federation setup in docs/end-to-end-flow.md — issuer/subject/audience MUST match
# Vercel's OIDC settings exactly or POST /oidc/v1/token returns 400.

locals {
  # Team-mode issuer (the safer default per the setup doc). For Global mode this
  # would be "https://oidc.vercel.com" — change here if you picked Global.
  vercel_issuer   = "https://oidc.vercel.com/${var.vercel_team}"
  vercel_audience = "https://vercel.com/${var.vercel_team}"

  # { "admin/production" = { sp = "admin", env = "production" }, ... }
  federation_policies = {
    for pair in setproduct(keys(var.service_principals), var.vercel_environments) :
    "${pair[0]}/${pair[1]}" => { sp = pair[0], env = pair[1] }
  }
}

resource "databricks_service_principal_federation_policy" "fp" {
  provider             = databricks.account
  for_each             = local.federation_policies
  service_principal_id = databricks_service_principal.sp[each.value.sp].id

  oidc_policy = {
    issuer    = local.vercel_issuer
    audiences = [local.vercel_audience]
    subject   = "owner:${var.vercel_team}:project:${var.vercel_project}:environment:${each.value.env}"
  }
}
