import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth, okta } from "better-auth/plugins";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/lib/env";

// End-user authentication is Okta-only (users do NOT exist in Databricks).
//
// Best-practice Okta integration: Better-Auth's dedicated `okta()` provider
// preset (the same one Firefly uses). It derives the OIDC discovery URL from
// the issuer, sets the `okta` provider id, scopes, PKCE, and Okta claim
// mapping — so we don't hand-roll the OIDC config. In Better-Auth 1.7 this
// registers `okta` as a first-class social provider, so the client triggers it
// with signIn.social({ provider: "okta" }).
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  plugins: [
    genericOAuth({
      config: [
        okta({
          clientId: env.oktaClientId,
          clientSecret: env.oktaClientSecret,
          // e.g. https://<tenant>.okta.com/oauth2/default
          issuer: env.oktaIssuer,
          // authClient.signOut() performs OIDC RP-initiated logout at Okta by
          // default; after it, Okta returns the user here (resolved against
          // BETTER_AUTH_URL). This URL must be registered as a "Sign-out
          // redirect URI" in the Okta app, or Okta rejects the logout.
          postLogoutRedirectURI: "/login",
        }),
      ],
    }),
  ],
  secret: env.betterAuthSecret,
  baseURL: env.betterAuthUrl,
});

export type Session = typeof auth.$Infer.Session;
