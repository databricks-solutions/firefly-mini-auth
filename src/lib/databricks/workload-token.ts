import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";

/**
 * The application's workload identity token (a Vercel-issued OIDC JWT).
 *
 * - On Vercel: injected into the function runtime automatically.
 * - Locally: populated by `vercel env pull` into VERCEL_OIDC_TOKEN (short-lived
 *   ~12h — re-pull to refresh).
 *
 * This is the `subject_token` fed into the Databricks WIF token exchange. It is
 * never sent to the browser.
 */
export function getWorkloadToken(): Promise<string> {
  return getVercelOidcToken();
}
