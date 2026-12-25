import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { hintPurchases, interrogationMessages, submissions } from "@/lib/db/schema";

// Every query here takes the userId from the SESSION (getCurrentUser), never from the browser.

export async function getBoughtHintIds(userId: string, caseId: string): Promise<string[]> {
  const rows = await db
    .select({ hintId: hintPurchases.hintId })
    .from(hintPurchases)
    .where(and(eq(hintPurchases.userId, userId), eq(hintPurchases.caseId, caseId)));
  return rows.map((row) => row.hintId);
}

export async function recordHintPurchase(userId: string, caseId: string, hintId: string): Promise<void> {
  // Buying the same hint twice does nothing: the table's primary key blocks duplicates.
  await db.insert(hintPurchases).values({ userId, caseId, hintId }).onConflictDoNothing();
}

export async function saveSubmission(submission: typeof submissions.$inferInsert): Promise<void> {
  await db.insert(submissions).values(submission);
}


// Every attempt by ONE player, newest first. Only ever called with the logged-in player's own id.
export async function getMySubmissions(userId: string) {
  return db
    .select({
      caseId: submissions.caseId,
      whoPoints: submissions.whoPoints,
      whyPoints: submissions.whyPoints,
      wherePoints: submissions.wherePoints,
      hintPenalty: submissions.hintPenalty,
      total: submissions.total,
      createdAt: submissions.createdAt,
    })
    .from(submissions)
    .where(eq(submissions.userId, userId))
    .orderBy(desc(submissions.createdAt))
    .limit(500);
}


export type InterrogationLine = { suspectId: string; role: "player" | "suspect"; content: string };

// One player's questions and answers for one case, oldest first.
export async function getInterrogation(userId: string, caseId: string): Promise<InterrogationLine[]> {
  return db
    .select({
      suspectId: interrogationMessages.suspectId,
      role: interrogationMessages.role,
      content: interrogationMessages.content,
    })
    .from(interrogationMessages)
    .where(and(eq(interrogationMessages.userId, userId), eq(interrogationMessages.caseId, caseId)))
    .orderBy(asc(interrogationMessages.createdAt));
}

// Saves a question and its answer together.
export async function saveExchange(userId: string, caseId: string, suspectId: string, question: string, answer: string) {
  const now = Date.now();
  await db.insert(interrogationMessages).values([
    { userId, caseId, suspectId, role: "player", content: question, createdAt: new Date(now) },
    { userId, caseId, suspectId, role: "suspect", content: answer, createdAt: new Date(now + 1) },
  ]);
}
