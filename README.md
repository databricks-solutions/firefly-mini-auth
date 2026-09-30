# Firefly mini-auth Reference Application

A **reference application** that implements Databricks [Partner Well-Authenticated Framework](https://pwaf.databricks.com/docs/built-on/authentication) for authenticating a Built-On application's tenant users. It shows how to:

1. Authenticate tenant users with **Okta**. Tenant users do **not** exist in Databricks.
2. Call Databricks **on behalf of the application** (a workload) using **Workload Identity Federation (WIF)** for service principals. There is no need for storing long-lived client secrets.
3. Show each user their tenant's data, read from Unity Catalog.

The browser and the end user **never touch Databricks**. All interaction with Databricks happen server-side.

## Technical Stack

Next.js application deployable on Vercel.

> Architecture, code map, and design rationale: [`CLAUDE.md`](CLAUDE.md).

## Prerequisites

1. Install the following:

```bash
brew install hashicorp/tap/terraform   # provisions Databricks assets (infra/provision.sh)
brew install vercel-cli      # OIDC workload identity: vercel link / env pull
brew install node            # Node.js runtime for the seed scripts + app
brew install pnpm            # runs db:push / db:seed:* and the dev server
brew install databricks/tap/databricks
```

2. A Databricks account and a workspace.
3. An Okta Integrator Free Plan with **Okta OIDC app**. Setup walkthrough: [`docs/end-to-end-flow.md`](docs/end-to-end-flow.md).
4. A free Vercel hobby account and a project called **firefly-mini-auth** in the account. Signup creates a personal team whose slug is the vercel team slug. Enable OIDC workload identity at **Project → Settings → Security → Secure Backend Access (OIDC)**.
5. Two Databricks profiles created as follows:

```bash
databricks auth login --host https://accounts.cloud.databricks.com --account-id databricks_account_id --profile fireflymini-account
databricks auth login --host https://databricks_workspace_host.cloud.databricks.com --profile fireflymini-ws
```


## Setup Steps

1. Copy infra/terraform/terraform.tfvars.example to infra/terraform/terraform.tfvars and env.example to env.local.
2. Enter you Databricks account ID, workspace host, workspace ID and vercel team slug (from prerequisites step 3) in terraform.tfvars.
3. Execute `infra/provision.sh SKIP_SEED=1`. This runs `terraform apply` to create the following assets in Databricks.

| File | Assets Created |
|---|---|
| terraform/identity.tf | 2 tenant service principals, 1 app service principal, app + tenant groups, group memberships, group workspace assignment + entitlements |
| terraform/federation.tf | OAuth federation policies for 3 service principals trusting the Vercel OIDC issuer (`https://oidc.vercel.com/<team>`) + your project subject |
| terraform/lakebase.tf | Lakebase (Autoscaling) project, databricks_superuser role granted to admin service principal |
| terraform/catalog.tf | pwaf_dev catalog + grants (app group=editor, tenants group=reader) |
| terraform/warehouse.tf | CAN_USE on the default serverless SQL warehouse for the app + tenant groups |
| terraform/outputs.tf | outputs client_ids, Lakebase endpoint and host, catalog name, SQL warehouse ID |

4. Copy the outputs of terraform to env.local as follows:

| Terraform Output | `.env.local` Variable |
|---|---|
| `admin_sp_client_id` | `ADMIN_SP_CLIENT_ID`, `LAKEBASE_USER` |
| `tenant_sp_client_ids` | `<tenant1-sp-client-id>` and `<tenant1-sp-client-id>` fields inside `TENANTS` array|
| `lakebase_endpoint` | `LAKEBASE_ENDPOINT` |
| `lakebase_host` | `LAKEBASE_HOST` |
| `catalog_name` | first segment of `UC_SALES_TABLE` |
| `sql_warehouse_id` | `SQL_WAREHOUSE_ID` |

5. Execute `vercel link` followed by `vercel env pull .env.oidc`. Copy `VERCEL_OIDC_TOKEN` to env.local. This token is short-lived. If you see authorization errors when connecting to Lakebase, execute `vercel env pull .env.oidc` and copy the token to `env.local` again.

```bash
vercel login                  # authenticates the CLI against your account
cd mini-auth
vercel link                   # creates .vercel/ and associates this dir with a project
vercel env pull .env.oidc
```

`vercel link` offers to create a new project. Point it at the existing firefly-mini-auth project.

6. Fill in the rest of `.env.local` variables.

7. Execute `infra/provision.sh SKIP_TERRAFORM=1`. This script in turn runs scripts/seed-lakebase.ts and scripts/seed-uc.ts to seed Lakebase and Unity Catalog:

```bash
# mints a Lakebase credential and runs drizzle-kit push to create Lakebase tables
pnpm db:push

# seeds tenants + user mappings from TENANTS / TENANT_USERS in .env.local
pnpm db:seed:lakebase

# creates + seeds Unity Catalog tables pwaf_dev.gold.agg_sales, pwaf_dev.gold.tenant_master) + a row filter function pwaf_dev.gold.row_filter_function applied to pwaf_dev.gold.agg_sales
pnpm db:seed:uc
```

## Local Development

```bash
pnpm install
pnpm dev -p 3000   # http://localhost:3000
```

## Notes
Databricks Agent Skills (`databricks aitools`) were used for building this application.

## License
(c) 2026-present Databricks, Inc. All rights reserved.

The source in this project is provided subject to the [Databricks License](https://databricks.com/db-license-source). See [LICENSE.md](/LICENSE.md) for details.