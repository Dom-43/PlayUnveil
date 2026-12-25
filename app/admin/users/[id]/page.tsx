import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getUserForAdmin, listAdminActions } from "@/lib/admin/user-lookup";
import { ActionList } from "../action-list";
import { liftSuspension } from "../actions";
import { adminTime, BAN_REASONS } from "../labels";
import { DeleteForm } from "../delete-form";
import { SuspendForm } from "../suspend-form";

export const metadata = { title: "Player · Unveil", robots: { index: false, follow: false } };

const DONE: Record<string, string> = {
  suspended: "Account suspended.",
  lifted: "Suspension lifted. They can log in again.",
};

async function Player({ params, searchParams }: Pick<PageProps<"/admin/users/[id]">, "params" | "searchParams">) {
  await requireAdmin();
  const { id } = await params;
  const { done } = await searchParams;
  const [user, actions] = await Promise.all([getUserForAdmin(id), listAdminActions(id)]);
  if (!user) {
    notFound();
  }

  return (
    <>
      <p className="eyebrow mt-6">{user.role === "admin" ? "Admin" : user.bannedAt ? "Suspended" : "Player"}</p>
      <h1 className="display mt-2 text-4xl break-words">{user.username}</h1>
      {typeof done === "string" && DONE[done] && <p className="card mt-4 text-sm">{DONE[done]}</p>}

      <dl className="card mt-6 grid grid-cols-2 gap-3 text-sm">
        <dt className="text-muted">Joined</dt>
        <dd>{adminTime(user.createdAt)} UTC</dd>
        <dt className="text-muted">Answers sent</dt>
        <dd>{user.answersSent}</dd>
        <dt className="text-muted">Reports sent</dt>
        <dd>{user.reportsSent}</dd>
        <dt className="text-muted">Private drafts</dt>
        <dd>{user.drafts}</dd>
      </dl>

      <h2 className="section-title">Community cases</h2>
      {user.cases.length === 0 ? (
        <p className="mt-4 text-sm text-muted">None sent for review.</p>
      ) : (
        <ul className="mt-4 space-y-2 text-sm">
          {user.cases.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/review/${c.id}`} prefetch={false} className="underline break-words">
                {c.title}
              </Link>{" "}
              <span className="text-muted">· {c.status}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Suspension</h2>
      {user.role === "admin" ? (
        <p className="mt-4 text-sm text-muted">Admin accounts can&apos;t be suspended here.</p>
      ) : user.bannedAt ? (
        <form action={liftSuspension} className="card mt-4 space-y-4">
          <input type="hidden" name="userId" value={user.id} />
          <p className="text-sm">
            Suspended {adminTime(user.bannedAt)} UTC{user.banReason && `: ${BAN_REASONS[user.banReason]}`}.
          </p>
          <button type="submit" className="btn">
            Lift suspension
          </button>
        </form>
      ) : (
        <SuspendForm userId={user.id} username={user.username} />
      )}

      {user.role !== "admin" && (
        <>
          <h2 className="section-title">Delete account</h2>
          {user.bannedAt ? (
            <DeleteForm userId={user.id} username={user.username} />
          ) : (
            <p className="mt-4 text-sm text-muted">Suspend the account first. Only suspended accounts can be deleted.</p>
          )}
        </>
      )}

      <h2 className="section-title">History</h2>
      <ActionList actions={actions} />
    </>
  );
}

export default function PlayerPage(props: PageProps<"/admin/users/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/admin/users" prefetch={false} className="back-link">
        ← Players
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Player params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
