import "server-only";
import { aliasedTable, asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminActions, communityCases, communityReports, submissions, users } from "@/lib/db/schema";

// ADMIN ONLY. Every caller must run requireAdmin() first.
// Shows as little as possible: names, dates, status and counts. Never a player's answers, their
// questions to suspects, their password hash or anything about their sessions.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_RESULTS = 25;

// Players whose name contains the text. With no text: the newest accounts.
// null means the text can't be part of a username.
export async function searchUsers(text: string) {
  const wanted = text.trim().toLowerCase();
  if (!/^[a-z0-9_]{0,20}$/.test(wanted)) {
    return null;
  }
  return db
    .select({ id: users.id, username: users.username, role: users.role, createdAt: users.createdAt, bannedAt: users.bannedAt })
    .from(users)
    // strpos, not LIKE: in LIKE the "_" that usernames may contain means "any character".
    .where(wanted ? sql`strpos(${users.username}, ${wanted}) > 0` : undefined)
    .orderBy(...(wanted ? [asc(users.username)] : [desc(users.createdAt)]))
    .limit(MAX_RESULTS);
}

export async function getUserForAdmin(userId: string) {
  if (!UUID.test(userId)) {
    return null;
  }
  const [user] = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      createdAt: users.createdAt,
      bannedAt: users.bannedAt,
      banReason: users.banReason,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) {
    return null;
  }
  const [[played], [reports], cases] = await Promise.all([
    db.select({ n: count() }).from(submissions).where(eq(submissions.userId, userId)),
    db.select({ n: count() }).from(communityReports).where(eq(communityReports.reporterId, userId)),
    db
      .select({ id: communityCases.id, title: sql<string>`${communityCases.content}->>'title'`, status: communityCases.status })
      .from(communityCases)
      .where(eq(communityCases.authorId, userId))
      .orderBy(desc(communityCases.createdAt))
      .limit(50),
  ]);
  return {
    ...user,
    answersSent: played.n,
    reportsSent: reports.n,
    // A draft is private until its author sends it in, so only its existence is counted.
    cases: cases.filter((c) => c.status !== "draft"),
    drafts: cases.filter((c) => c.status === "draft").length,
  };
}

// The newest admin actions, for everyone or about one player.
export async function listAdminActions(targetUserId?: string) {
  if (targetUserId !== undefined && !UUID.test(targetUserId)) {
    return [];
  }
  const admins = aliasedTable(users, "admins");
  const targets = aliasedTable(users, "targets");
  return db
    .select({
      id: adminActions.id,
      action: adminActions.action,
      reason: adminActions.reason,
      createdAt: adminActions.createdAt,
      admin: admins.username,
      target: targets.username,
      targetId: targets.id,
    })
    .from(adminActions)
    .leftJoin(admins, eq(admins.id, adminActions.adminId))
    .leftJoin(targets, eq(targets.id, adminActions.targetUserId))
    .where(targetUserId ? eq(adminActions.targetUserId, targetUserId) : undefined)
    .orderBy(desc(adminActions.createdAt))
    .limit(MAX_RESULTS);
}
