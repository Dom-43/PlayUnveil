import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import { db } from "@/lib/db";
import {
  communityCases,
  communityCaseSolutions,
  communityReports,
  users,
} from "@/lib/db/schema";
import { isCaseId } from "./access";

// ADMIN ONLY. Every caller must run requireAdmin() first (two-factor included): these functions
// don't check who is asking, they only make sure each change is a valid one.

// Cases waiting for review, oldest first, and published cases (which can be taken down).
export async function listCasesForReview() {
  const columns = {
    id: communityCases.id,
    title: sql<string>`${communityCases.content}->>'title'`,
    author: users.username,
    submittedAt: communityCases.submittedAt,
    publishedAt: communityCases.publishedAt,
  };
  const [pending, published] = await Promise.all([
    db
      .select(columns)
      .from(communityCases)
      .innerJoin(users, eq(users.id, communityCases.authorId))
      .where(eq(communityCases.status, "pending"))
      .orderBy(asc(communityCases.submittedAt)),
    db
      .select(columns)
      .from(communityCases)
      .innerJoin(users, eq(users.id, communityCases.authorId))
      .where(eq(communityCases.status, "published"))
      .orderBy(desc(communityCases.publishedAt))
      .limit(100),
  ]);
  return { pending, published };
}

// Everything about one case, the answer included, for the reviewer.
export async function getCaseForReview(caseId: string) {
  if (!isCaseId(caseId)) {
    return null;
  }
  const [row] = await db
    .select({
      id: communityCases.id,
      status: communityCases.status,
      content: communityCases.content,
      secret: communityCaseSolutions.solution,
      authorId: communityCases.authorId,
      author: users.username,
      reviewNote: communityCases.reviewNote,
    })
    .from(communityCases)
    .innerJoin(
      communityCaseSolutions,
      eq(communityCaseSolutions.caseId, communityCases.id),
    )
    .innerJoin(users, eq(users.id, communityCases.authorId))
    .where(eq(communityCases.id, caseId))
    .limit(1);
  return row ?? null;
}

export type Decision = "approve" | "reject" | "remove" | "restore";

// The only status changes a reviewer may make.
const ALLOWED = {
  approve: { from: ["pending"], to: "published" },
  reject: { from: ["pending"], to: "rejected" },
  remove: { from: ["published", "paused"], to: "removed" },
  // Paused after reports, and the admin decides the reports were wrong.
  restore: { from: ["paused"], to: "published" },
} as const;

// Applies a reviewer's decision. "not-found" also covers a case that is no longer in the right
// state (for example the author withdrew it a moment ago). "own-case": nobody reviews their own case.
export async function decideCase(
  caseId: string,
  adminId: string,
  decision: Decision,
  note: string | null,
): Promise<"ok" | "not-found" | "own-case"> {
  if (!isCaseId(caseId) || !(decision in ALLOWED)) {
    return "not-found";
  }
  const { from, to } = ALLOWED[decision];
  return db.transaction(async (tx) => {
    // State, id and "not the reviewer's own case" are checked in the statement that makes the
    // change, so two reviewers (or a reviewer and the author) can't both act on the same old state.
    const changed = await tx
      .update(communityCases)
      .set({
        status: to,
        reviewNote:
          decision === "approve" || decision === "restore" ? null : note,
        reviewedBy: adminId,
        publishedAt:
          decision === "approve"
            ? sql`now()`
            : decision === "remove"
              ? null
              : undefined,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(communityCases.id, caseId),
          inArray(communityCases.status, [...from]),
          ne(communityCases.authorId, adminId),
        ),
      )
      .returning({ id: communityCases.id });
    if (changed.length > 0) {
      // Sending back, taking down or restoring a case deals with its open reports too, in the same transaction.
      if (decision !== "approve") {
        await tx
          .update(communityReports)
          .set({ resolvedAt: sql`now()`, resolvedBy: adminId })
          .where(
            and(
              eq(communityReports.caseId, caseId),
              isNull(communityReports.resolvedAt),
            ),
          );
      }
      return "ok";
    }
    const own = await tx
      .select({ id: communityCases.id })
      .from(communityCases)
      .where(
        and(
          eq(communityCases.id, caseId),
          eq(communityCases.authorId, adminId),
        ),
      )
      .limit(1);
    return own.length > 0 ? "own-case" : "not-found";
  });
}

// ---------- Reports ----------

// Cases with reports nobody has dealt with yet, most reported first. Any status: an author may have
// withdrawn a reported case to edit it, and the reviewer should still see the reports when it comes back.
export async function listReportedCases() {
  return db
    .select({
      id: communityCases.id,
      title: sql<string>`${communityCases.content}->>'title'`,
      status: communityCases.status,
      author: users.username,
      openReports: count(communityReports.id),
      firstReportedAt: sql<Date>`min(${communityReports.createdAt})`,
    })
    .from(communityReports)
    .innerJoin(communityCases, eq(communityCases.id, communityReports.caseId))
    .innerJoin(users, eq(users.id, communityCases.authorId))
    .where(isNull(communityReports.resolvedAt))
    .groupBy(communityCases.id, users.username)
    .orderBy(
      desc(count(communityReports.id)),
      sql`min(${communityReports.createdAt})`,
    )
    .limit(100);
}

// One case's open reports: reason, note and time only. Never who sent them, not even to admins on
// this page (the id stays in the database for abuse checks, and in the security log).
export async function getOpenReports(caseId: string) {
  if (!isCaseId(caseId)) return [];
  return db
    .select({
      reason: communityReports.reason,
      note: communityReports.note,
      createdAt: communityReports.createdAt,
    })
    .from(communityReports)
    .where(
      and(
        eq(communityReports.caseId, caseId),
        isNull(communityReports.resolvedAt),
      ),
    )
    .orderBy(asc(communityReports.createdAt));
}

// An admin decides the reports were wrong: the case stays as it is and the reports are closed.
// Nobody may dismiss reports about their own case.
export async function dismissReports(
  caseId: string,
  adminId: string,
): Promise<"ok" | "none" | "own-case"> {
  if (!isCaseId(caseId)) return "none";
  const closed = await db
    .update(communityReports)
    .set({ resolvedAt: sql`now()`, resolvedBy: adminId })
    .where(
      and(
        eq(communityReports.caseId, caseId),
        isNull(communityReports.resolvedAt),
        // The author check is inside the same statement, like decideCase.
        // A paused case is dealt with by restoring or removing it instead.
        sql`exists (select 1 from ${communityCases} where ${communityCases.id} = ${caseId} and ${communityCases.authorId} <> ${adminId} and ${communityCases.status} <> 'paused')`,
      ),
    )
    .returning({ id: communityReports.id });
  if (closed.length > 0) return "ok";
  const own = await db
    .select({ id: communityCases.id })
    .from(communityCases)
    .where(
      and(eq(communityCases.id, caseId), eq(communityCases.authorId, adminId)),
    )
    .limit(1);
  return own.length > 0 ? "own-case" : "none";
}
