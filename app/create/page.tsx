import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listOwnCases, MAX_UNFINISHED } from "@/lib/community/access";
import { createCase } from "./actions";

export const metadata = { title: "Create a case · Unveil" };

const STATUS_LABELS = {
  draft: "Draft",
  pending: "Waiting for review",
  published: "Published",
  paused: "Paused after reports",
  rejected: "Needs changes",
  removed: "Removed",
} as const;

const ERRORS: Record<string, string> = {
  limit: `You can have at most ${MAX_UNFINISHED} unfinished cases. Finish or delete one first.`,
  "too-many": "You've started a lot of cases in the last hour. Try again later.",
};

async function MyCases({ searchParams }: Pick<PageProps<"/create">, "searchParams">) {
  // Your own cases only: the id comes from the session, never from the URL.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { error } = await searchParams;
  const cases = await listOwnCases(user.id);

  return (
    <>
      <h1 className="display mt-6 text-4xl reveal">Create a case</h1>
      <p className="mt-2 text-muted">
        Write your own mystery for other players. Every case is checked by us before it goes public.
      </p>

      <form action={createCase} className="mt-6">
        <button type="submit" className="btn">
          New case
        </button>
      </form>
      {typeof error === "string" && ERRORS[error] && <p className="error mt-3">{ERRORS[error]}</p>}

      <h2 className="section-title">Your cases</h2>
      {cases.length === 0 ? (
        <p className="mt-4 text-muted">You haven&apos;t started a case yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {cases.map((c) => (
            <li key={c.id} className="card">
              <Link href={`/create/${c.id}`} className="font-semibold hover:underline">
                {c.title}
              </Link>
              <p className="mt-1 text-sm text-muted">{STATUS_LABELS[c.status]}</p>
              {c.status === "rejected" && c.reviewNote && (
                <p className="mt-2 text-sm whitespace-pre-line">Reviewer&apos;s note: {c.reviewNote}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function CreatePage(props: PageProps<"/create">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <MyCases searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
