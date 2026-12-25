import "server-only";
import { and, countDistinct, eq, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  communityCases,
  communityReports,
  reportReasons,
  users,
  type ReportReason,
} from "@/lib/db/schema";
import { isCaseId } from "./access";
import { HIDDEN_CHARACTERS, LINK_OR_EMAIL } from "./validate";

export const MAX_REPORT_NOTE = 300;

// A published case is hidden automatically once this many DIFFERENT players have open reports on it.
// Only accounts older than MIN_REPORTER_AGE_HOURS count, so a batch of fresh extra accounts can't
// take a case down. Pausing only hides the case: an admin still decides whether to restore or remove it.
export const PAUSE_AFTER_REPORTS = 3;
export const MIN_REPORTER_AGE_HOURS = 24;

export function isReportReason(value: string): value is ReportReason {
  return (reportReasons as readonly string[]).includes(value);
}

// The note is optional and shown only to admins, as plain text. Still: no hidden characters, and no
// links or email addresses, so a report can't be used to send an admin to a phishing page.
export function checkReportNote(note: string): string | null {
  if (note.length > MAX_REPORT_NOTE)
    return `Keep the note under ${MAX_REPORT_NOTE} characters.`;
  if (HIDDEN_CHARACTERS.test(note))
    return "The note contains hidden or control characters.";
  if (LINK_OR_EMAIL.test(note))
    return "The note can't contain links or email addresses.";
  return null;
}

export type ReportOutcome =
  "ok" | "paused" | "not-found" | "own-case" | "already";

// Records one player's report about a published case.
// The reporter id always comes from the session. One report per player per case is enforced by a unique index, so two requests at the same moment can't both be counted.
export async function reportCase(
  caseId: string,
  reporterId: string,
  reason: ReportReason,
  note: string,
): Promise<ReportOutcome> {
  if (!isCaseId(caseId)) {
    return "not-found";
  }
  return db.transaction(async (tx) => {
    // Only published cases can be reported. A draft or a case waiting for review looks like one that
    // doesn't exist, so reports can't be used to find out which ids are real.
    const [found] = await tx
      .select({ authorId: communityCases.authorId })
      .from(communityCases)
      .innerJoin(users, eq(users.id, communityCases.authorId))
      .where(
        and(
          eq(communityCases.id, caseId),
          eq(communityCases.status, "published"),
          isNull(users.bannedAt), // a suspended player's cases are hidden already
        ),
      )
      .limit(1)
      // Lock the case row: reports on the same case are handled one at a time, so three reports
      // arriving together can't each count only two and all miss the pause.
      .for("update", { of: communityCases });
    if (!found) {
      return "not-found";
    }
    if (found.authorId === reporterId) {
      return "own-case";
    }
    const inserted = await tx
      .insert(communityReports)
      .values({ caseId, reporterId, reason, note: note || null })
      .onConflictDoNothing()
      .returning({ id: communityReports.id });
    if (inserted.length === 0) {
      return "already";
    }

    // Count different reporters with open reports, ignoring accounts younger than the minimum age
    // (and deleted accounts, whose reports no longer have a reporter) and suspended accounts.
    const [{ reporters }] = await tx
      .select({ reporters: countDistinct(communityReports.reporterId) })
      .from(communityReports)
      .innerJoin(users, eq(users.id, communityReports.reporterId))
      .where(
        and(
          eq(communityReports.caseId, caseId),
          isNull(communityReports.resolvedAt),
          isNull(users.bannedAt),
          lte(
            users.createdAt,
            sql`now() - make_interval(hours => ${MIN_REPORTER_AGE_HOURS})`,
          ),
        ),
      );
    if (reporters < PAUSE_AFTER_REPORTS) {
      return "ok";
    }
    const paused = await tx
      .update(communityCases)
      .set({ status: "paused", updatedAt: sql`now()` })
      .where(
        and(
          eq(communityCases.id, caseId),
          eq(communityCases.status, "published"),
        ),
      )
      .returning({ id: communityCases.id });
    return paused.length > 0 ? "paused" : "ok";
  });
}
