import "server-only";
import { and, eq, gt, sql, isNull} from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { adminMfa, sessions, users } from "@/lib/db/schema";
import { hashToken, SESSION_COOKIE, type CurrentUser } from "./session";

// How long a two-factor check lasts before the admin is asked again.
const MFA_FRESH_HOURS = 12;

export type AdminGate =
  | { status: "not-admin" }
  | { status: "needs-setup" | "needs-verify" | "ok"; user: CurrentUser };

// Where does this session stand? Used by proxy.ts AND by every admin page and action.
// Everything is read fresh from the database, and the 12 hours are measured by the database clock.
export async function checkAdminGate(
  token: string | undefined,
): Promise<AdminGate> {
  if (!token) {
    return { status: "not-admin" };
  }
  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      mfaEnabled: sql<boolean>`${adminMfa.enabledAt} is not null`,
      mfaFresh: sql<boolean>`coalesce(${sessions.mfaVerifiedAt} > now() - make_interval(hours => ${MFA_FRESH_HOURS}), false)`,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(adminMfa, eq(adminMfa.userId, users.id))
    .where(
      and(
        eq(sessions.id, hashToken(token)),
        gt(sessions.expiresAt, sql`now()`),
        isNull(users.bannedAt), // this query is separate from session.ts, so it needs its own check
      ),
    )
    .limit(1);

  if (!row || row.role !== "admin") {
    return { status: "not-admin" };
  }
  const user: CurrentUser = {
    id: row.id,
    username: row.username,
    role: row.role,
  };
  if (!row.mfaEnabled) {
    return { status: "needs-setup", user };
  }
  if (!row.mfaFresh) {
    return { status: "needs-verify", user };
  }
  return { status: "ok", user };
}

async function currentGate(): Promise<AdminGate> {
  const cookieStore = await cookies();
  return checkAdminGate(cookieStore.get(SESSION_COOKIE)?.value);
}

// Call this at the top of EVERY admin page and admin action.
// Not an admin: "page not found", so they can't even tell an admin area exists.
// An admin without a fresh two-factor check: sent to set it up, or to enter a code.
export async function requireAdmin(): Promise<CurrentUser> {
  const gate = await currentGate();
  if (gate.status === "not-admin") {
    notFound();
  }
  if (gate.status === "needs-setup") {
    redirect("/admin/setup");
  }
  if (gate.status === "needs-verify") {
    redirect("/admin/verify");
  }
  return gate.user;
}

// ONLY for the two-factor setup and verify pages and their actions: an admin who hasn't passed
// the second step yet. Everything else must use requireAdmin().
export async function requireAdminForMfa(): Promise<
  Exclude<AdminGate, { status: "not-admin" }>
> {
  const gate = await currentGate();
  if (gate.status === "not-admin") {
    notFound();
  }
  return gate;
}
