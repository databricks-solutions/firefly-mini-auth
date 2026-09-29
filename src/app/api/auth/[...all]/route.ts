import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

// Better-Auth touches Lakebase (Postgres/TCP) via the Drizzle adapter, so this
// handler must run on the Node.js runtime, not Edge.
export const runtime = "nodejs";

export const { GET, POST } = toNextJsHandler(auth);
