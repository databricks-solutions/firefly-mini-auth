import "server-only";
import {
  newTokenCredentials,
  tokenProviderFn,
  type Credentials,
} from "@databricks/sdk-auth";
import { PostgresClient } from "@databricks/sdk-postgres/v1";
import { StatementExecutionClient } from "@databricks/sdk-statementexecution/v1";
import { env } from "@/lib/env";
import type { ExchangedToken } from "./sp-token-cache";

// The JS SDK has no built-in WIF/token-exchange credential provider, so we do
// the exchange ourselves (token-exchange.ts) and hand the resulting bearer to
// the SDK via a simple token provider.
function credentialsFor(token: ExchangedToken): Credentials {
  return newTokenCredentials(
    "oauth-token-federation",
    tokenProviderFn(async () => ({
      value: token.accessToken,
      type: "Bearer",
      expiry: new Date(token.expiresAt),
    })),
  );
}

export function postgresClient(token: ExchangedToken): PostgresClient {
  return new PostgresClient({
    host: env.databricksHost,
    credentials: credentialsFor(token),
  });
}

export function statementClient(token: ExchangedToken): StatementExecutionClient {
  return new StatementExecutionClient({
    host: env.databricksHost,
    credentials: credentialsFor(token),
  });
}
