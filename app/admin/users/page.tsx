import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listAdminActions, MAX_RESULTS, searchUsers } from "@/lib/admin/user-lookup";
import { ActionList } from "./action-list";
import { adminTime } from "./labels";

export const metadata = { title: "Players · Unveil", robots: { index: false, follow: false } };

async function Users({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  await requireAdmin();
  const { q, error, done } = await searchParams;
  const text = typeof q === "string" ? q : "";
  const [found, actions] = await Promise.all([searchUsers(text), listAdminActions()]);

  return (
    <>
      <h1 className="display mt-6 text-4xl reveal">Players</h1>
      {error === "not-suspended" && <p className="error mt-4">That account isn&apos;t suspended any more, or was deleted.</p>}
      {done === "deleted" && <p className="card mt-4 text-sm">Account deleted.</p>}
      <form action="/admin/users" className="mt-6 flex gap-3">
        <input name="q" aria-label="Username" placeholder="Search by username" defaultValue={text} maxLength={20} className="field" />
        <button type="submit" className="btn">
          Search
        </button>
      </form>

      <h2 className="section-title">{text ? "Results" : "Newest accounts"}</h2>
      {found === null ? (
        <p className="mt-4 text-sm text-muted">Usernames only have letters, numbers and underscores.</p>
      ) : found.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No players found.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {found.map((u) => (
            <li key={u.id} className="card">
              <Link href={`/admin/users/${u.id}`} prefetch={false} className="font-semibold hover:underline">
                {u.username}
              </Link>
              {u.role === "admin" && <span className="ml-2 text-sm text-muted">admin</span>}
              {u.bannedAt && <span className="ml-2 text-sm text-accent">suspended</span>}
              <p className="mt-1 text-sm text-muted">Joined {adminTime(u.createdAt)} UTC</p>
            </li>
          ))}
        </ul>
      )}
      {found?.length === MAX_RESULTS && <p className="mt-2 text-xs text-muted">Only the first {MAX_RESULTS} are shown.</p>}

      <h2 className="section-title">Recent admin actions</h2>
      <ActionList actions={actions} />
    </>
  );
}

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/admin" prefetch={false} className="back-link">
        ← Dashboard
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Users searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
