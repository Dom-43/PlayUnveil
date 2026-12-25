import "server-only";
import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { DELETE_REASONS, type DeleteReason } from "@/lib/ban-reasons";
import { db } from "@/lib/db";
import { adminActions, banReasons, sessions, users, type BanReason } from "@/lib/db/schema";

// ADMIN ONLY. Every caller must run requireAdmin() first (two-factor included): these functions
// don't check who is asking, they only make sure each change is a valid one.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBanReason(value: string): value is BanReason {
  return (banReasons as readonly string[]).includes(value);
}

// Suspends a player. Nothing is deleted except their logins, so a wrong ban can be undone.
// "not-found" also covers admins, the admin's own account and players who are already suspended.
export async function banUser(targetId: string, adminId: string, reason: BanReason): Promise<"ok" | "not-found"> {
  if (!UUID.test(targetId) || !isBanReason(reason)) {
    return "not-found";
  }
  return db.transaction(async (tx) => {
    // Every rule is in the statement that makes the change, so nothing can slip in between a
    // separate check and the ban (for example two admins banning the same player together).
    const banned = await tx
      .update(users)
      .set({ bannedAt: sql`now()`, banReason: reason })
      .where(
        and(
          eq(users.id, targetId),
          eq(users.role, "player"), // a stolen admin session can't lock out another admin
          ne(users.id, adminId),
          isNull(users.bannedAt),
        ),
      )
      .returning({ id: users.id });
    if (banned.length === 0) {
      return "not-found";
    }
    // Log them out everywhere. The ban check in session.ts already blocks these sessions; deleting
    // them means they stay dead if the player is unbanned later.
    await tx.delete(sessions).where(eq(sessions.userId, targetId));
    // Same transaction: if this record can't be written, the ban doesn't happen either.
    await tx.insert(adminActions).values({ adminId, action: "ban", targetUserId: targetId, reason });
    return "ok";
  });
}

// Lifts a suspension. Their cases and leaderboard place come back by themselves, because the ban only hid them.
export async function unbanUser(targetId: string, adminId: string): Promise<"ok" | "not-found"> {
  if (!UUID.test(targetId)) {
    return "not-found";
  }
  return db.transaction(async (tx) => {
    const unbanned = await tx
      .update(users)
      .set({ bannedAt: null, banReason: null })
      .where(and(eq(users.id, targetId), ne(users.id, adminId), isNotNull(users.bannedAt)))
      .returning({ id: users.id });
    if (unbanned.length === 0) {
      return "not-found";
    }
    await tx.insert(adminActions).values({ adminId, action: "unban", targetUserId: targetId });
    return "ok";
  });
}

export function isDeleteReason(value: string): value is DeleteReason {
  return (DELETE_REASONS as readonly string[]).includes(value);
}

// Deletes a player for good. Only a player who is ALREADY suspended: the step that can't be undone
// always comes after one that can. "not-found" also covers admins and a username that doesn't match.
export async function deleteUserAsAdmin(
  targetId: string,
  adminId: string,
  typedUsername: string,
  reason: DeleteReason,
): Promise<"ok" | "not-found"> {
  if (!UUID.test(targetId) || !isDeleteReason(reason)) {
    return "not-found";
  }
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(users)
      .where(
        and(
          eq(users.id, targetId),
          eq(users.role, "player"),
          ne(users.id, adminId),
          isNotNull(users.bannedAt),
          eq(users.username, typedUsername), // checked by the database, not just by the form
        ),
      )
      .returning({ id: users.id });
    if (deleted.length === 0) {
      return "not-found";
    }
    // The record says that an account was deleted, by whom, when and why, but not whose it was.
    await tx.insert(adminActions).values({ adminId, action: "delete", targetUserId: null, reason });
    return "ok";
  });
}
