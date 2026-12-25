import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { listPublishedCases } from "@/lib/community/play";

export const metadata = { title: "Community cases · Unveil" };

async function CaseList() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="card mt-8 text-center">
        <p>Community cases are written by players and open to members.</p>
        <p className="mt-6">
          <Link href="/signup" className="btn">
            Sign up to play them
          </Link>
        </p>
        <p className="mt-4 text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="underline">
            Log in
          </Link>
        </p>
      </div>
    );
  }

  const cases = await listPublishedCases();
  if (cases.length === 0) {
    return <p className="mt-8 text-muted">No community cases yet. Why not write the first?</p>;
  }
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 reveal-list">
      {cases.map((c) => (
        <li key={c.id}>
          <Link href={`/community/${c.id}`} className="card block h-full transition hover:border-accent/60">
            <p className="eyebrow">
              {c.content.setting} · {c.content.difficulty}
            </p>
            <h2 className="display mt-2 text-2xl break-words">{c.content.title}</h2>
            <p className="mt-2 text-sm text-paper/75 break-words">{c.content.summary}</p>
            <p className="mt-3 text-xs text-muted">by {c.author}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function CommunityPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="display text-4xl">Community cases</h1>
      <p className="mt-3 text-muted">
        Written by players and checked by us before they appear. They don&apos;t count towards the leaderboard.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted">Loading…</p>}>
        <CaseList />
      </Suspense>
    </main>
  );
}
