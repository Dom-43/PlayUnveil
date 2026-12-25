import { NextResponse, type NextRequest } from "next/server";
import { checkAdminGate } from "@/lib/auth/admin";
import { SESSION_COOKIE } from "@/lib/auth/session";

// The two pages an admin may open before passing two-factor.
const MFA_PAGES = new Set(["/admin/setup", "/admin/verify"]);

// First lock on the admin area. Proxy runs BEFORE the page starts sending, so a non-admin gets a
// real 404, exactly the same as a page that doesn't exist. (A check inside the page alone can't do
// that: the page has already started sending with status 200 by then.)
// The admin pages and every admin action check AGAIN with requireAdmin(). Never rely on this file alone.
export async function proxy(request: NextRequest) {
  const gate = await checkAdminGate(request.cookies.get(SESSION_COOKIE)?.value);

  if (gate.status === "not-admin") {
    // Show the normal "page not found" for a path that doesn't exist.
    return NextResponse.rewrite(new URL("/__not-found", request.url));
  }
  // An admin, but two-factor isn't set up or isn't fresh: only the two-factor pages are open.
  if (gate.status !== "ok" && !MFA_PAGES.has(request.nextUrl.pathname)) {
    const page =
      gate.status === "needs-setup" ? "/admin/setup" : "/admin/verify";
    return NextResponse.redirect(new URL(page, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
