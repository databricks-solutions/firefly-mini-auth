# Authentication Details

This document describes how an end user signs in with Okta, from clicking the button to a rendered dashboard, and how they sign out. End users authenticate **only** with Okta; they never exist in — or sign in to — Databricks.

The stack: **Better-Auth** for managing end-user sessions + its `okta()` generic-OAuth provider. Sessions persisted to **Databricks Lakebase** (Postgres) through the Drizzle adapter. Better-Auth runs on the Node.js runtime.

## Create an Okta OIDC Application

This is a summary of the steps required to create an OIDC application in Okta. Please refer to [Okta's documentation](https://help.okta.com/oie/en-us/content/topics/apps/apps_app_integration_wizard_oidc.htm) for details.

In the Okta Admin console → **Applications and Resources → Applications → Create App Integration**:

- Sign-in method: **OIDC – OpenID Connect**.
- Application type: **Web Application** (a confidential, server-side app — it has a client secret).
- **Sign-in redirect URIs** — add both the local and deployed `https://<your-app>.vercel.app/api/auth/callback/okta` URLs.
- **Sign-out redirect URIs** — add both the local and deployed `https://<your-app>.vercel.app/login` URLs.
- Grant type: **Authorization Code** (Better-Auth adds PKCE automatically).
- Assign the users/groups who should be able to log in.

## better-auth Tables in Lakebase

`pnpm db:push` creates `user`, `session`, `account`, `verification` as part of the Drizzle schema. What each is for:


| Table          | Needed because                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `user`         | canonical end-user record (id, **email**, name). The email is the join key to `user_tenant_rel`.                                 |
| `session`      | server-side session store; the cookie holds a token that maps to a row here. `getServerSession()` validates against it.          |
| `account`      | links a `user` to their Okta identity (`providerId="okta"`, `accountId`, tokens). One user could have multiple linked providers. |
| `verification` | short-lived values for the OAuth/PKCE flow. Required by the core even though we only use OAuth login.                            |

## Login Flow

This is an overview of the login flow.

```
Browser                          Next.js (Node runtime)                Lakebase
  │  signIn.oauth2(okta) ───────▶ /api/auth/* (Better-Auth handler)
  │                               │  redirect to Okta ───────────────▶ Okta
  │  ◀───────── Okta login + redirect back to /api/auth/callback/okta
  │                               │  create user/session/account ────▶ (Drizzle adapter)
  │  ◀── Set-Cookie (session) ────┤
  │  GET /dashboard ─────────────▶ middleware: cookie present?
  │                               │  getServerSession() ─────────────▶ validate session row
  │                               │  email → tenant lookup → …
```

### 1. Unauthenticated user is bounced to `/login`
A request to a protected route (`/dashboard/*`) is intercepted at the edge and, with no session cookie present, redirected to `/login`. This is a fast cookie **presence** check only — no Lakebase call.

- **File · Method:** `src/middleware.ts` · `middleware()` (via `getSessionCookie(request)`)

### 2. User clicks "Sign in with Okta"
The login card's click handler kicks off the social sign-in, asking Better-Auth to send the user to the `okta` provider and to return them to `/dashboard` afterwards.

- **File · Method:** `src/components/login-card.tsx` · `handleSignIn()` → `authClient.signIn.social({ provider: "okta", callbackURL: "/dashboard" })`

### 3. The browser client forwards the request to the server
`signIn.social` is provided by the Better-Auth React client. It issues a `POST /api/auth/sign-in/social` to the app's own server.

- **File · Method:** `src/lib/auth-client.ts` · `authClient` (`createAuthClient(...)`), exported `signIn`

### 4. The server builds the Okta authorization redirect
The catch-all auth handler receives the request and hands it to the `auth` instance. The `okta()` provider derives Okta's OIDC discovery/authorize endpoints from the configured `issuer`, generates the PKCE verifier + `state` + `nonce`, persists them for the callback to verify, and responds with a redirect to Okta's authorize URL.

- **File · Method:** `src/app/api/auth/[...all]/route.ts` · `POST` (`toNextJsHandler(auth)`)
- **Config:** `src/lib/auth.ts` · `auth` — `genericOAuth({ config: [okta({ clientId, clientSecret, issuer })] })`

<details>
<summary><strong>What this looks like hand-rolled (without Better-Auth)</strong></summary>

If you implemented this route yourself (say `GET /api/auth/sign-in/okta`), it would do five things and return a 302.

**a. Discover Okta's endpoints.** OIDC issuers publish metadata; fetch once and cache rather than hardcoding paths:

```
GET {OKTA_ISSUER}/.well-known/openid-configuration
→ { authorization_endpoint, token_endpoint, jwks_uri, ... }
```

**b. Generate PKCE.** Binds the eventual code redemption to this browser, so a stolen `code` is useless:

```ts
code_verifier  = base64url(randomBytes(32));           // secret, kept server-side
code_challenge = base64url(sha256(code_verifier));     // sent to Okta now
code_challenge_method = "S256";
```

**c. Generate `state` and `nonce`.** Both are opaque, CSPRNG-random, URL-safe strings — the security comes from unpredictability and per-request uniqueness.

```ts
import { randomBytes } from "node:crypto";
const url   = (b: Buffer) => b.toString("base64url"); // 32 bytes → 43 chars
const state = url(randomBytes(32)); // CSRF: round-tripped through Okta, re-checked at callback
const nonce = url(randomBytes(32)); // replay: asserted == the `nonce` claim in the returned ID token
```

**d. Persist the per-request secrets, keyed to the browser.** `code_verifier`, `state`, and `nonce` are created here but consumed at the callback — a separate
request — so they must be stashed where the callback can retrieve and then discard them. Set a short-lived `HttpOnly` + `Secure` + `SameSite=Lax` cookie (or a random id pointing at a server-side record). `Lax` (not `Strict`) is required: the callback arrives via a top-level cross-site redirect from Okta, which `Strict` would suppress.

**e. Build the URL and 302.**

```
302 → {authorization_endpoint}?
        client_id={OKTA_CLIENT_ID}
        &redirect_uri={BETTER_AUTH_URL}/api/auth/callback/okta
        &response_type=code
        &scope=openid%20email%20profile
        &state={state}
        &nonce={nonce}
        &code_challenge={code_challenge}
        &code_challenge_method=S256
```

`response_type=code` selects the authorization-code flow (the code, not a token, returns to the browser); `redirect_uri` must byte-match one registered in the Okta app.

</details>

### 5. User authenticates at Okta
The browser is now on Okta's hosted login (credentials, MFA, any org policies).

### 6. Okta redirects back to the callback with an authorization code
On success Okta redirects to `GET /api/auth/callback/okta?code=…&state=…` (this exact URL must be registered as a Sign-in redirect URI in the Okta app). The same catch-all handler processes it.

- **File · Method:** `src/app/api/auth/[...all]/route.ts` · `GET` (`toNextJsHandler(auth)`)

### 7. Better-Auth exchanges the code for tokens
Internally, Better-Auth first validates `state` (comparing the value returned in step 6 against the one it stored in step 4 — a client-side CSRF check). It then POSTs to Okta's token endpoint with the `code`, `clientId` + `clientSecret`, and the PKCE `code_verifier` it stashed in step 4. **Okta** then validates, server-side: the **authorization code** (that it's authentic, unexpired, not already used, issued to this `client_id`, and that `redirect_uri` matches the original `/authorize` request); the **PKCE** binding (`SHA256(code_verifier)` equals the `code_challenge` from step 4); and the **client credentials**.  Only if all pass does Okta return the tokens. Better-Auth also asserts the ID token's `nonce` claim matches the value it sent, then reads the user's identity claims (email, name) from the ID token / userinfo.

- **File · Method:** `src/lib/auth.ts` · `auth` — the `okta()` provider preset (Better-Auth performs the exchange internally)

### 8. The user, account, and session are persisted to Lakebase
Better-Auth upserts a row in `user` and a linked `account` (the Okta identity), creates a `session` row, and sets a signed HTTP-only session cookie on the response. 

- **File · Method:** `src/lib/auth.ts` · `auth` — `database: drizzleAdapter(db, { provider: "pg", schema })`
- **Schema:** `src/db/schema/auth.ts` · `user` / `account` / `session`
- **Connection:** `src/db/index.ts` · `db`

### 9. Browser is redirected to the dashboard
With the cookie set, Better-Auth completes the flow by redirecting to the `callbackURL` from step 2 (`/dashboard`).

- **File · Method:** _Better-Auth handler redirect (honors the `callbackURL` passed in step 2)_

### 10. The dashboard reads the authoritative, DB-backed session
The dashboard is a Node.js server component. It reads the session by validating the cookie against the `session` table (not just checking cookie presence). No session ⇒ redirect to `/login`; otherwise it uses `session.user.email` as the identity for the downstream Databricks flow.

- **File · Method:** `src/app/dashboard/page.tsx` · `DashboardPage()` → `getServerSession()`
- **Implementation:** `src/lib/session.ts` · `getServerSession()` = `auth.api.getSession({ headers: await headers() })`


## Sign-out Flow

### 11. User clicks "Sign out"
The handler calls `authClient.signOut()`, which `POST`s `/api/auth/sign-out`. Better-Auth deletes the `session` row, clears the cookie, and — because the `okta()` provider is configured for RP-initiated logout — returns Okta's `end_session` URL. The client's redirect plugin sends the browser to Okta to end the Okta session; Okta then returns the user to `postLogoutRedirectURI` (`/login`). If no provider-logout URL comes back, the handler navigates to `/login` itself.

- **File · Method:** `src/components/sign-out-button.tsx` · `handleSignOut()` → `authClient.signOut()`
- **Config:** `src/lib/auth.ts` · `auth` — `okta({ postLogoutRedirectURI: "/login" })` (the `/login` URL must be registered as a Sign-out redirect URI in Okta)

## At a glance

```
[/dashboard] --no cookie--> middleware.ts ──redirect──> /login
                                                          │
login-card.tsx handleSignIn() → authClient.signIn.social("okta")
                                                          │
        POST /api/auth/sign-in/social  → route.ts POST → auth.ts (okta provider)
                                                          │  builds authorize URL
                                                          ▼
                                                   Okta login (external)
                                                          │  code + state
                                                          ▼
        GET /api/auth/callback/okta    → route.ts GET  → auth.ts
             exchange code → tokens → upsert user/account + session (Lakebase)
                             set session cookie, redirect → /dashboard
                                                          │
        dashboard/page.tsx → getServerSession() (session.ts) → validates cookie vs DB
                             → email → downstream Databricks flow
```


## Troubleshooting

| Symptom                                   | Likely Cause                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| Okta login redirects but errors on return | callback URI not registered, or wrong path (must be `/api/auth/callback/okta`)      |
| "Invalid state" / cookie issues           | `BETTER_AUTH_URL` / `NEXT_PUBLIC_BETTER_AUTH_URL` don't match the actual origin     |
| Login fails with a DB error               | tables not created (`pnpm db:push`), or the Lakebase credential/WIF chain is broken |
| Session not found after login             | `getServerSession()` running on Edge — it needs the Node runtime                    |
| Signature/decrypt errors after redeploy   | `BETTER_AUTH_SECRET` changed between environments                                   |
| `POST /oidc/v1/token` → **400**           | issuer/subject/audience in the federation policy ≠ Vercel OIDC settings                         |
| Login works, but tenant sales 400         | tenant SP is missing its **own** federation policy                                              |
| Local Databricks calls fail after a while | `VERCEL_OIDC_TOKEN` expired — re-run `vercel env pull`                                          |


