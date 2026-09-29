# CLAUDE.md — orientation map for `mini-auth`

Read this first. It provides a map of what this application is, how it's built, where each
concern lives, and the conventions you must not break. For task depth, follow
the doc pointers at the bottom. `README.md` is a human readable quickstart; this is the
architectural index.

## What mini-auth is

A **reference application** implementing Databricks' [Partner Well-Authenticated Framework (PWAF)](https://pwaf.databricks.com/docs/built-on/authentication) for authenticating a **Built-On application's tenant users**: authenticate tenant users with **Okta** (they do **not** exist in Databricks), then call Databricks **as the application workload** using **Workload Identity Federation (WIF)** — no long-lived client secrets — and show each user their tenant's data (here: total sales from Unity Catalog). **The browser and the tenant user never touch Databricks;** all Databricks work is server-only. Single Next.js (TypeScript) app, deployed on Vercel, backed by Databricks Lakebase (Postgres) and Unity Catalog.

## End-to-End Flow (the 4 hops)

```
Okta login → Better-Auth session (email only)
 → server-only tenant-sales-flow.ts:
   1. getWorkloadToken()            Vercel OIDC JWT              (workload-token.ts)
   2. exchange → ADMIN SP token     POST {host}/oidc/v1/token    (token-exchange.ts)
   3. Lakebase lookup               user_tenant_rel ⋈ tenant_master → tenant + tenant SP id
   4. exchange → TENANT SP token    (same exchange, different client_id)
   5. UC query                      SELECT sum_sales on a SQL warehouse (sales-query.ts)
 → { tenant_name, sum_sales } rendered
```

Steps 1–2 feed the Lakebase connection: the admin SP token mints a short-lived Lakebase credential used as the Postgres password.

## Code Map

| Path | Concern |
|---|---|
| `src/lib/databricks/` | **server-only** Databricks logic (`import "server-only"`), one file per concern. |
| ├ `workload-token.ts` | `getWorkloadToken()` = `getVercelOidcToken()` — the workload federated token. |
| ├ `token-exchange.ts` | `exchangeForSp(clientId, subject)` — WIF: `POST /oidc/v1/token`, `grant_type=token-exchange`, `subject_token_type=…:jwt`. Cache-first. |
| ├ `sp-token-cache.ts` | in-memory SP-token cache, keyed by `client_id + scope` |
| ├ `sdk-client.ts` | builds SDK clients; feeds the exchanged token via `newTokenCredentials("oauth-token-federation", tokenProviderFn(…))` presented as a Bearer header. |
| ├ `lakebase-connection.ts` | `getLakebaseCredential()` — admin SP token → `PostgresClient.generateDatabaseCredential()` (→ `POST /api/2.0/postgres/credentials`); cached to ~1h. |
| ├ `tenant-lookup.ts` | `findTenantForUser(email)` — Drizzle join over the shared `db`. |
| ├ `sales-query.ts` | `sumSales(client, tenantId)` via `@databricks/sdk-statementexecution`. |
| └ `tenant-sales-flow.ts` | `getTenantSales(email)` — orchestrates the 4 hops. |
| `src/db/index.ts` | `drizzle(postgres-js)` over Lakebase; **async `password` callback** mints a fresh credential per new connection; `max_lifetime` recycles under the token TTL. |
| `src/db/schema/{auth,tenant}.ts` | Better-Auth core tables + `tenant_master` / `user_tenant_rel`; created by `drizzle-kit push`. |
| `src/lib/{auth,auth-client,session,env}.ts` | Better-Auth (Okta provider) + typed env accessor. |
| `src/app/` | `login/`, `dashboard/` (server component, Node runtime), `api/auth/[...all]`. |
| `src/middleware.ts` | **Edge-safe** guard: session-cookie presence only, no DB. |
| `scripts/` | `_lakebase.ts` (shared WIF helper), `print-database-url.ts`, `seed-lakebase.ts`, `seed-uc.ts`, `list-lakebase-details.ts`. |
| `infra/` | Terraform provisioning of Databricks assets + `provision.sh` orchestrator (see `README.md`). |

## Key Decisions & Rationale

- **WIF is hand-rolled and fed to the SDK.** The JS SDK has no token-exchange/WIF credential provider, so we call `POST /oidc/v1/token` ourselves and inject the result via `newTokenCredentials(...)`. A returned token is bound to **one SP**, so the admin SP and **each** tenant SP need their **own federation policy**.
- **Vercel OIDC is the workload identity.** `getVercelOidcToken()` works identically on Vercel (injected) and locally (`vercel env pull`).
- **Single datastore: Databricks Lakebase.** Both the Better-Auth session store and the tenant tables live in one Lakebase instance. The Postgres password is a short-lived OAuth credential (admin SP), rotated via the postgres-js async `password` callback.
- **Two-token Lakebase chain** (don't conflate): the SP OAuth token authenticates the `generateDatabaseCredential` REST call; the credential it returns is the Postgres password. The SP token is *not* the DB password.

## Conventions You Must Not Break

- **Node.js runtime only** for all auth/DB/Databricks code (`export const runtime = "nodejs"`) — Lakebase needs TCP, unavailable on Edge. Middleware stays Edge-safe (cookie check only).
- **`import "server-only"`** on every Databricks/DB module — the OIDC token and SP tokens must never reach the browser.
- **The Databricks JS SDK (`@databricks/sdk-*`) is Beta — versions are pinned.** Expect shape/path drift on upgrade; a thin REST fallback is the escape hatch. When touching SDK calls, verify shapes against the installed version.
- **Security boundary is the UC row filter**, not the app: `seed-uc.ts` applies a row-filter function on `agg_sales` keyed on `current_user()` (the tenant SP's client id), so a tenant SP reads only its own rows. Preserve it.

## Common Tasks

- **Setup & provisioning** (two-phase `provision.sh`, Terraform→`.env.local` mapping, seeding): see `README.md` → Setup Steps.
- **Local dev:** `pnpm install && pnpm dev`.
- **Env vars:** `.env.example` is the authoritative template.

## Reference Documents

| Doc | For |
|---|---|
| `README.md` | quickstart, architecture summary, prerequisites, deploy |
| `docs/end-to-end-flow.md` | Okta / OIDC auth + Better-Auth wiring + Vercel OIDC workload identity / federation policy setup |
