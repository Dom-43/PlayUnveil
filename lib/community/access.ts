import "server-only";
import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { communityCases, communityCaseSolutions, users } from "@/lib/db/schema";
import { completenessProblems, type CommunityCaseContent, type CommunityCaseSecret } from "./validate";

// Every function here takes the author's id from the SESSION (passed in by the caller) and puts it
// in the database query itself. A case that exists but belongs to someone else looks exactly the
// same as a case that doesn't exist: both give null, so nobody can tell which ids are real.

// Statuses an author may still change. Pending, published and removed cases are locked.
const EDITABLE = ["draft", "rejected"] as const;
// Unfinished cases (draft or rejected) one player may have at once.
export const MAX_UNFINISHED = 5;
// Cases one player may have waiting for review at once.
export const MAX_PENDING = 2;

// Case ids are random UUIDs. Anything else is refused before it reaches the database
// (a malformed id would otherwise make Postgres throw an error).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isCaseId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

// One of the author's own cases, with its secret part, or null.
export async function getOwnCase(caseId: string, authorId: string) {
  if (!isCaseId(caseId)) {
    return null;
  }
  const [row] = await db
    .select({
      id: communityCases.id,
      status: communityCases.status,
      content: communityCases.content,
      reviewNote: communityCases.reviewNote,
      secret: communityCaseSolutions.solution,
    })
    .from(communityCases)
    .innerJoin(communityCaseSolutions, eq(communityCaseSolutions.caseId, communityCases.id))
    .where(and(eq(communityCases.id, caseId), eq(communityCases.authorId, authorId)))
    .limit(1);
  return row ?? null;
}

// The author's own cases, newest first. Titles and statuses only, never the answers.
export function listOwnCases(authorId: string) {
  return db
    .select({
      id: communityCases.id,
      title: sql<string>`${communityCases.content}->>'title'`,
      status: communityCases.status,
      reviewNote: communityCases.reviewNote,
      updatedAt: communityCases.updatedAt,
    })
    .from(communityCases)
    .where(eq(communityCases.authorId, authorId))
    .orderBy(sql`${communityCases.updatedAt} desc`);
}

// Creates a new draft. Returns its id, or null if the author already has too many unfinished cases.
export async function createOwnCase(authorId: string, content: CommunityCaseContent, secret: CommunityCaseSecret) {
  return db.transaction(async (tx) => {
    // Lock the author's row first, so two "New case" clicks at the same moment can't both pass the
    // count below and go over the limit. The second waits until the first has finished.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, authorId)).for("update");

    const [{ unfinished }] = await tx
      .select({ unfinished: count() })
      .from(communityCases)
      .where(and(eq(communityCases.authorId, authorId), inArray(communityCases.status, EDITABLE)));
    if (unfinished >= MAX_UNFINISHED) {
      return null;
    }

    const [created] = await tx.insert(communityCases).values({ authorId, content }).returning({ id: communityCases.id });
    await tx.insert(communityCaseSolutions).values({ caseId: created.id, solution: secret });
    return created.id;
  });
}

// Saves the author's changes. Returns false if the case isn't theirs, doesn't exist, or is locked.
export async function saveOwnCase(
  caseId: string,
  authorId: string,
  content: CommunityCaseContent,
  secret: CommunityCaseSecret,
): Promise<boolean> {
  if (!isCaseId(caseId)) {
    return false;
  }
  return db.transaction(async (tx) => {
    // Owner, id and status are checked in the same statement that makes the change, so nothing can
    // slip in between a separate check and the save (for example an admin approving the case).
    const updated = await tx
      .update(communityCases)
      .set({ content, status: "draft", updatedAt: sql`now()` })
      .where(
        and(
          eq(communityCases.id, caseId),
          eq(communityCases.authorId, authorId),
          inArray(communityCases.status, EDITABLE),
        ),
      )
      .returning({ id: communityCases.id });
    if (updated.length === 0) {
      return false;
    }
    await tx.update(communityCaseSolutions).set({ solution: secret }).where(eq(communityCaseSolutions.caseId, caseId));
    return true;
  });
}

// Deletes one of the author's cases. A case an admin removed is kept as a record until the
// author's account is deleted.
export async function deleteOwnCase(caseId: string, authorId: string): Promise<boolean> {
  if (!isCaseId(caseId)) {
    return false;
  }
  const deleted = await db
    .delete(communityCases)
    .where(
      and(eq(communityCases.id, caseId), eq(communityCases.authorId, authorId), ne(communityCases.status, "removed")),
    )
    .returning({ id: communityCases.id });
  return deleted.length > 0;
}

// Sends a finished case for review. It is then locked until an admin decides.
export async function submitOwnCase(
  caseId: string,
  authorId: string,
): Promise<"ok" | "not-found" | "incomplete" | "limit"> {
  if (!isCaseId(caseId)) {
    return "not-found";
  }
  return db.transaction(async (tx) => {
    // Lock the author (for the pending limit) and the case itself (so a save can't change it
    // between the completeness check below and the status change).
    await tx.select({ id: users.id }).from(users).where(eq(users.id, authorId)).for("update");
    const [row] = await tx
      .select({ status: communityCases.status, content: communityCases.content })
      .from(communityCases)
      .where(and(eq(communityCases.id, caseId), eq(communityCases.authorId, authorId)))
      .for("update");
    if (!row || !(EDITABLE as readonly string[]).includes(row.status)) {
      return "not-found";
    }
    const [secret] = await tx
      .select({ solution: communityCaseSolutions.solution })
      .from(communityCaseSolutions)
      .where(eq(communityCaseSolutions.caseId, caseId));
    // Checked on the server from what is SAVED, whatever the editor showed.
    if (!secret || completenessProblems(row.content, secret.solution).length > 0) {
      return "incomplete";
    }
    const [{ pending }] = await tx
      .select({ pending: count() })
      .from(communityCases)
      .where(and(eq(communityCases.authorId, authorId), eq(communityCases.status, "pending")));
    if (pending >= MAX_PENDING) {
      return "limit";
    }
    await tx
      .update(communityCases)
      .set({ status: "pending", submittedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(communityCases.id, caseId));
    return "ok";
  });
}

// Takes a pending or published case back to a draft so the author can change it. A published
// case stops being public straight away, and has to be reviewed again before it comes back.
export async function withdrawOwnCase(caseId: string, authorId: string): Promise<boolean> {
  if (!isCaseId(caseId)) {
    return false;
  }
  const withdrawn = await db
    .update(communityCases)
    .set({ status: "draft", publishedAt: null, updatedAt: sql`now()` })
    .where(
      and(
        eq(communityCases.id, caseId),
        eq(communityCases.authorId, authorId),
        inArray(communityCases.status, ["pending", "published"]),
      ),
    )
    .returning({ id: communityCases.id });
  return withdrawn.length > 0;
}
