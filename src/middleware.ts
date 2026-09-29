import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Edge-safe guard: only checks for the presence of the session cookie (no DB
// call — Lakebase/TCP is unreachable from the Edge runtime). Authoritative,
// DB-backed validation happens in the Node server components via
// getServerSession().
export function middleware(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
