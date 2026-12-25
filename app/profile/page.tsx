import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicCase, rankedCaseIds } from "@/lib/cases";
import { getMySubmissions } from "@/lib/progress";
import { DeleteAccountForm } from "./delete-account-form";
import { DownloadDataForm } from "./download-data-form";

export const metadata = { title: "Your profile · Unveil" };

async function ProfileDetails() {
  // Your own profile only: the id comes from the session, never from the URL.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const attempts = await getMySubmissions(user.id);

  // Group attempts by case. Attempts are newest first, so the LAST one we see is the first attempt.
  const byCase = new Map<string, { first: number; best: number; count: number }>();
  for (const a of attempts) {
    const entry = byCase.get(a.caseId);
    if (entry) {
      entry.first = a.total;
      entry.best = Math.max(entry.best, a.total);
      entry.count++;
    } else {
      byCase.set(a.caseId, { first: a.total, best: a.total, count: 1 });
    }
  }
  const ranked = [...byCase.entries()].filter(([caseId]) => rankedCaseIds.includes(caseId));
  const leaderboardScore = ranked.reduce((sum, [, c]) => sum + c.first, 0);
  return (
    <>
      <h1 className="display mt-6 text-4xl reveal">{user.username}</h1>
      <p className="mt-2 text-muted">
        Leaderboard score: <span className="font-semibold">{leaderboardScore}</span> from {ranked.length} ranked case
        {ranked.length === 1 ? "" : "s"}
      </p>

      <h2 className="section-title">Your cases</h2>
      {byCase.size === 0 ? (
        <p className="mt-4 text-muted">
          You haven&apos;t submitted a theory yet. <Link href="/" className="underline">Pick a case</Link>.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {[...byCase.entries()].map(([caseId, c]) => (
            <li key={caseId} className="card">
              <Link href={`/cases/${caseId}`} className="font-semibold hover:underline">
                {getPublicCase(caseId)?.title ?? caseId}
              </Link>
              <p className="mt-1 text-sm text-muted">
              {rankedCaseIds.includes(caseId) ? "" : "Practice · "}First attempt: {c.first} · Best: {c.best} · Attempts: {c.count}
              </p>
            </li>
          ))}
        </ul>
      )}

      {attempts.length > 0 && (
        <>
          <h2 className="section-title">History</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {attempts.map((a, i) => (
              <li key={i} className="flex justify-between gap-4 border-t border-line pt-2">
                <span>
                  {getPublicCase(a.caseId)?.title ?? a.caseId} · Who {a.whoPoints} · Why {a.whyPoints} · Where{" "}
                  {a.wherePoints} · Hints −{a.hintPenalty}
                </span>
                <span className="shrink-0 font-semibold">{a.total}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 className="section-title">Your data</h2>
      <DownloadDataForm />

      <h2 className="section-title">Delete account</h2>
      <DeleteAccountForm />
    </>
  );
}

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <ProfileDetails />
      </Suspense>
    </main>
  );
}
