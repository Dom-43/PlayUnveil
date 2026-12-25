import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { communityCases, communityCaseSolutions, users } from "@/lib/db/schema";
import { isCaseId } from "./access";

// Everything here only ever returns PUBLISHED cases. A draft, a case waiting for review, a rejected
// or a removed case looks exactly like one that doesn't exist. So does any case by a suspended player.

export async function listPublishedCases() {
  return db
    .select({
      id: communityCases.id,
      content: communityCases.content,
      author: users.username,
      publishedAt: communityCases.publishedAt,
    })
    .from(communityCases)
    .innerJoin(users, eq(users.id, communityCases.authorId))
    .where(and(eq(communityCases.status, "published"), isNull(users.bannedAt)))
    .orderBy(desc(communityCases.publishedAt))
    .limit(100);
}

// The public part of one published case: never the solution.
export async function getPlayableCase(caseId: string) {
  if (!isCaseId(caseId)) return null;
  const [row] = await db
    .select({
      id: communityCases.id,
      content: communityCases.content,
      authorId: communityCases.authorId,
      author: users.username,
    })
    .from(communityCases)
    .innerJoin(users, eq(users.id, communityCases.authorId))
    .where(and(eq(communityCases.id, caseId), eq(communityCases.status, "published"), isNull(users.bannedAt)))
    .limit(1);
  return row ?? null;
}

// The secret part, for marking only. Read in the SAME query as the status check, so a case that was
// withdrawn or removed a moment ago can't be marked.
export async function getPlayableSecret(caseId: string) {
  if (!isCaseId(caseId)) return null;
  const [row] = await db
    .select({
      content: communityCases.content,
      authorId: communityCases.authorId,
      secret: communityCaseSolutions.solution,
    })
    .from(communityCases)
    .innerJoin(communityCaseSolutions, eq(communityCaseSolutions.caseId, communityCases.id))
    .innerJoin(users, eq(users.id, communityCases.authorId))
    .where(and(eq(communityCases.id, caseId), eq(communityCases.status, "published"), isNull(users.bannedAt)))
    .limit(1);
  return row ?? null;
}
