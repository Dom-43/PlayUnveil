import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getOwnCase, MAX_PENDING } from "@/lib/community/access";
import { completenessProblems, toDraft } from "@/lib/community/validate";
import { deleteCase, submitCase, withdrawCase } from "../actions";
import { CaseEditor } from "./case-editor";

export const metadata = { title: "Edit case · Unveil" };

const LOCKED_MESSAGES = {
  pending: "This case is waiting for review, so it can't be changed right now. You can withdraw it to keep editing.",
  published: "This case is published. To change it, withdraw it: it stops being public until it's reviewed again.",
  paused: "Several players reported this case, so it's hidden while an admin looks at it. You can't change it until they decide.",
  removed: "This case was removed by a moderator.",
} as const;

const SUBMIT_ERRORS: Record<string, string> = {
  incomplete: "Fill in everything on the \"still to do\" list, save, then send it again.",
  limit: `You can have at most ${MAX_PENDING} cases waiting for review at once.`,
  "too-many": "You've sent a lot of cases for review in the last hour. Try again later.",
};

async function Editor({ params, searchParams }: Pick<PageProps<"/create/[id]">, "params" | "searchParams">) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { id } = await params;
  const { error, sent } = await searchParams;
  // Only the author's own case, checked in the database query. Anyone else gets "not found",
  // exactly as if the case didn't exist.
  const found = await getOwnCase(id, user.id);
  if (!found) {
    notFound();
  }

  const deleteForm = found.status !== "removed" && (
    <form action={deleteCase} className="mt-10 border-t border-line pt-6">
      <input type="hidden" name="caseId" value={found.id} />
      <label className="flex items-start gap-3 text-sm text-paper/80">
        <input type="checkbox" name="confirm" required className="mt-1 size-4 accent-accent" />
        <span>Yes, delete this case permanently. This can&apos;t be undone.</span>
      </label>
      <button type="submit" className="btn-ghost mt-3">
        Delete this case
      </button>
    </form>
  );

  const notice = (
    <>
      {sent === "1" && found.status === "pending" && (
        <p className="card mt-6 text-sm">Sent for review. We&apos;ll check it soon.</p>
      )}
      {typeof error === "string" && SUBMIT_ERRORS[error] && <p className="error mt-6">{SUBMIT_ERRORS[error]}</p>}
    </>
  );

  if (found.status === "draft" || found.status === "rejected") {
    const problems = completenessProblems(found.content, found.secret);
    return (
      <>
        {notice}
        {found.status === "rejected" && found.reviewNote && (
          <div className="card mt-6">
            <p className="font-semibold">A reviewer asked for changes</p>
            <p className="mt-1 whitespace-pre-line text-sm">{found.reviewNote}</p>
          </div>
        )}
        <CaseEditor
          caseId={found.id}
          initialDraft={toDraft(found.content, found.secret)}
          initialProblems={problems}
        />
        <form action={submitCase} className="card mt-6">
          <input type="hidden" name="caseId" value={found.id} />
          <p className="text-sm text-muted">
            Save first. Once sent, the case is locked until we&apos;ve reviewed it.
          </p>
          <button type="submit" className="btn mt-3" disabled={problems.length > 0}>
            Send for review
          </button>
        </form>
        {deleteForm}
      </>
    );
  }

  return (
    <>
      <h1 className="display mt-6 text-4xl">{found.content.title}</h1>
      {notice}
      <p className="mt-4">{LOCKED_MESSAGES[found.status]}</p>
      {(found.status === "pending" || found.status === "published") && (
        <form action={withdrawCase} className="mt-4">
          <input type="hidden" name="caseId" value={found.id} />
          <button type="submit" className="btn-ghost">
            Withdraw to edit
          </button>
        </form>
      )}
      {found.status === "removed" && found.reviewNote && (
        <p className="mt-2 whitespace-pre-line text-sm text-muted">Reason: {found.reviewNote}</p>
      )}
      {deleteForm}
    </>
  );
}

export default function EditCasePage(props: PageProps<"/create/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/create" className="back-link">
        ← Your cases
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Editor params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
