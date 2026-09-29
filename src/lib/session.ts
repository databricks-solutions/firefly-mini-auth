import "server-only";
import { headers } from "next/headers";
import { auth } from "./auth";

/** Authoritative, DB-backed session read. Node.js runtime only. */
export async function getServerSession() {
  return auth.api.getSession({ headers: await headers() });
}
