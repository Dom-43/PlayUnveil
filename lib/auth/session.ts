import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql} from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 30;

// The database only ever stores this hash, never the token itself.
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  // 32 random bytes from the operating system's secure random generator.
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}
export type CurrentUser = {
  id: string;
  username: string;
  role: "player" | "admin";
};

// Looks up the logged-in player for a session token. The role is read fresh from the database
// every time, so removing someone's admin role takes effect on their very next request.
export async function findUserBySessionToken(token: string): Promise<CurrentUser | null> {
  const [row] = await db
    .select({ id: users.id, username: users.username, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);

  return row ?? null;
}

// Who is logged in for this request? Returns null if nobody is.
// cache() means it only hits the database once per request, however many times it's called.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  return findUserBySessionToken(token);
});

export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    // Remove it from the database, so the token is useless even if someone copied it.
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  cookieStore.delete(SESSION_COOKIE);
}

// Records that this session just passed two-factor (admins only). Lasts until log out, or 12 hours.
export async function markCurrentSessionMfaVerified(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.update(sessions).set({ mfaVerifiedAt: sql`now()` }).where(eq(sessions.id, hashToken(token)));
  }
}
