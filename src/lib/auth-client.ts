import { createAuthClient } from "better-auth/react";

// Better-Auth 1.7 registers generic-OAuth providers (our Okta provider) as
// first-class social providers, so no client plugin is needed — sign in with
// authClient.signIn.social({ provider: "okta" }).
export const authClient = createAuthClient({
  baseURL:
    process.env.NEXT_PUBLIC_BETTER_AUTH_URL ??
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"),
});

export const { signIn, signOut, useSession } = authClient;
