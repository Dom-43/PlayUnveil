import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  adminActions,
  communityCases,
  communityCaseSolutions,
  communityReports,
  hintPurchases,
  interrogationMessages,
  securityEvents,
  submissions,
  users,
} from "@/lib/db/schema";

// Everything we hold that is linked to one account, for its owner. The user id must come from the
// session. Every query below is limited to that id, and every column is named on purpose: a column
// added to a table later is NOT exported until someone decides it should be.
export async function exportAccountData(userId: string) {
  const [[account], hints, answers, interrogations, cases, reports, events, actions] = await Promise.all([
    db
      .select({ username: users.username, role: users.role, joined: users.createdAt, suspendedAt: users.bannedAt, suspensionReason: users.banReason })
      .from(users)
      .where(eq(users.id, userId)),
    db
      .select({ case: hintPurchases.caseId, hint: hintPurchases.hintId, at: hintPurchases.createdAt })
      .from(hintPurchases)
      .where(eq(hintPurchases.userId, userId))
      .orderBy(asc(hintPurchases.createdAt)),
    db
      .select({
        case: submissions.caseId,
        who: submissions.whoAnswer,
        where: submissions.whereAnswer,
        why: submissions.whyAnswer,
        whoPoints: submissions.whoPoints,
        wherePoints: submissions.wherePoints,
        whyPoints: submissions.whyPoints,
        hintPenalty: submissions.hintPenalty,
        total: submissions.total,
        at: submissions.createdAt,
      })
      .from(submissions)
      .where(eq(submissions.userId, userId))
      .orderBy(asc(submissions.createdAt)),
    db
      .select({
        case: interrogationMessages.caseId,
        suspect: interrogationMessages.suspectId,
        from: interrogationMessages.role,
        text: interrogationMessages.content,
        at: interrogationMessages.createdAt,
      })
      .from(interrogationMessages)
      .where(eq(interrogationMessages.userId, userId))
      .orderBy(asc(interrogationMessages.createdAt)),
    db
      .select({
        status: communityCases.status,
        content: communityCases.content,
        solution: communityCaseSolutions.solution, // their own case, so their own answer
        reviewNote: communityCases.reviewNote,
        created: communityCases.createdAt,
        updated: communityCases.updatedAt,
        submitted: communityCases.submittedAt,
        published: communityCases.publishedAt,
      })
      .from(communityCases)
      .leftJoin(communityCaseSolutions, eq(communityCaseSolutions.caseId, communityCases.id))
      .where(eq(communityCases.authorId, userId))
      .orderBy(asc(communityCases.createdAt)),
    db
      .select({
        case: communityReports.caseId,
        reason: communityReports.reason,
        note: communityReports.note,
        at: communityReports.createdAt,
        closed: sql<boolean>`${communityReports.resolvedAt} is not null`,
      })
      .from(communityReports)
      .where(eq(communityReports.reporterId, userId))
      .orderBy(asc(communityReports.createdAt)),
    db
      .select({ event: securityEvents.type, at: securityEvents.createdAt })
      .from(securityEvents)
      .where(eq(securityEvents.userId, userId))
      .orderBy(asc(securityEvents.createdAt)),
    db
      .select({ action: adminActions.action, reason: adminActions.reason, at: adminActions.createdAt })
      .from(adminActions)
      .where(eq(adminActions.targetUserId, userId))
      .orderBy(asc(adminActions.createdAt)),
  ]);

  return {
    about: "Everything Unveil stores that is linked to your account. Times are UTC.",
    leftOut: [
      "Your password hash and login session codes, because they protect your account.",
      "The scrambled (hashed) IP address on each security record. We never store the real address.",
      "Who reported or reviewed your cases, or suspended your account, to protect those people.",
    ],
    account,
    hints,
    answers,
    interrogations,
    casesYouWrote: cases,
    reportsYouSent: reports,
    securityRecords: events,
    suspensionHistory: actions,
  };
}
