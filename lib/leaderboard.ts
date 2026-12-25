import "server-only";
import { asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { submissions, users } from "@/lib/db/schema";
import { rankedCaseIds } from "@/lib/cases";

// Top players. Only each player's FIRST attempt at each case counts, so guessing
// every combination until you get it right doesn't climb the leaderboard.
// Returns usernames and scores only: never ids, answers or anything private.
export async function getLeaderboard(limit = 50) {
  const firstAttempts = db
    .selectDistinctOn([submissions.userId, submissions.caseId], {
      userId: submissions.userId,
      total: submissions.total,
    })
    .from(submissions)
    .where(inArray(submissions.caseId, rankedCaseIds)) // practice cases never count
    .orderBy(submissions.userId, submissions.caseId, submissions.createdAt)
    .as("first_attempts");

  const score = sql<number>`sum(${firstAttempts.total})::int`;

  return db
    .select({
      username: users.username,
      score,
      casesPlayed: sql<number>`count(*)::int`,
    })
    .from(firstAttempts)
    .innerJoin(users, eq(users.id, firstAttempts.userId))
    .where(isNull(users.bannedAt)) // suspended players are hidden, and come back if unbanned
    .groupBy(users.id, users.username)
    .orderBy(desc(score), asc(users.username))
    .limit(limit);
}
