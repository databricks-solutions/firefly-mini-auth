#!/usr/bin/env bash
# One-shot setup: provision Databricks assets with Terraform, then create and
# seed the app tables with the existing Node/tsx scripts (which authenticate via
# Vercel OIDC / WIF — the same path the app uses at runtime).
#
# Prereqs (see README.md → Setup Steps):
#   1. infra/terraform/terraform.tfvars filled in.
#   2. Terraform provider auth for BOTH the account and workspace (env vars or a
#      CLI profile).
#   3. .env.local populated at the repo root:
#        vercel env pull .env.local           # VERCEL_OIDC_TOKEN (~12h) + app vars
#      plus the Terraform-derived values (printed after apply below):
#        ADMIN_SP_CLIENT_ID, LAKEBASE_ENDPOINT/HOST/USER, and the tenant SP
#        client ids inside TENANTS.
#
# Flags (as env vars):
#   SKIP_TERRAFORM=1   run only the seed steps
#   SKIP_SEED=1        run only Terraform (provision, no data)
#   AUTO_APPROVE=1     pass -auto-approve to `terraform apply`

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TF_DIR="$SCRIPT_DIR/terraform"

log() { printf '\n\033[1;34m==>\033[0m %s\n' "$1"; }

# --- 1. Provision (Terraform) ------------------------------------------------
if [[ "${SKIP_TERRAFORM:-}" != "1" ]]; then
  log "Terraform: init + apply ($TF_DIR)"
  terraform -chdir="$TF_DIR" init -input=false
  apply_args=(-input=false)
  [[ "${AUTO_APPROVE:-}" == "1" ]] && apply_args+=(-auto-approve)
  terraform -chdir="$TF_DIR" apply "${apply_args[@]}"

  log "Terraform outputs — ensure these are reflected in $REPO_ROOT/.env.local"
  terraform -chdir="$TF_DIR" output
fi

if [[ "${SKIP_SEED:-}" == "1" ]]; then
  log "SKIP_SEED=1 — provisioning done, skipping seed."
  exit 0
fi

# --- 2. Create + seed app tables (Node/tsx via WIF) --------------------------
cd "$REPO_ROOT"

if [[ ! -f .env.local ]]; then
  echo "ERROR: $REPO_ROOT/.env.local not found." >&2
  echo "       Run 'vercel env pull .env.local' and add the Terraform-derived" >&2
  echo "       SP client ids + LAKEBASE_* values (see outputs above) first." >&2
  exit 1
fi

log "drizzle-kit push — create Better-Auth + tenant tables in Lakebase"
pnpm db:push

log "Seed Lakebase tenant registry (tenant_master + user_tenant_rel)"
pnpm db:seed:lakebase

log "Seed Unity Catalog (agg_sales + tenant_master + row filter)"
pnpm db:seed:uc

log "Done. If a seed fails with an auth error, re-run 'vercel env pull .env.local' (token expires ~12h) and retry."
