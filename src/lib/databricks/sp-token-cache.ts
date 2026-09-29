import "server-only";

/** A service-principal access token obtained via WIF token exchange. */
export interface ExchangedToken {
  accessToken: string;
  /** Epoch milliseconds at which the token expires. */
  expiresAt: number;
}

const DEFAULT_SKEW_MS = 60_000;

// Process-local cache, keyed by the caller's opaque key (SP client_id + scope).
// On Vercel this lives for the lifetime of a warm function instance — good
// enough to avoid re-exchanging on every request without persisting tokens.
const cache = new Map<string, ExchangedToken>();

export function getCachedToken(
  key: string,
  skewMs = DEFAULT_SKEW_MS,
): ExchangedToken | null {
  const token = cache.get(key);
  if (token && Date.now() + skewMs < token.expiresAt) return token;
  return null;
}

export function putCachedToken(key: string, token: ExchangedToken): void {
  cache.set(key, token);
}
