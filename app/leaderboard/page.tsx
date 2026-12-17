import { Suspense } from "react";
import Link from "next/link";
import { getLeaderboard } from "@/lib/leaderboard";

export const metadata = { title: "Leaderboard · Unveil" };

async function LeaderboardTable() {
  const rows = await getLeaderboard();

  if (rows.length === 0) {
    return <p className="mt-6 text-muted">No one has submitted a theory yet. Be the first!</p>;
  }

  return (
    <table className="mt-6 w-full text-left">
      <thead className="eyebrow">
        <tr>
          <th className="py-2 pr-4">Rank</th>
          <th className="py-2 pr-4">Detective</th>
          <th className="py-2 pr-4">Cases</th>
          <th className="py-2 text-right">Score</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.username} className="border-t border-line">
            <td className="py-2 pr-4">{i + 1}</td>
            <td className="py-2 pr-4 font-semibold">{row.username}</td>
            <td className="py-2 pr-4">{row.casesPlayed}</td>
            <td className="py-2 text-right">{row.score}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function LeaderboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <h1 className="display mt-6 text-4xl reveal">Leaderboard</h1>
      <p className="mt-2 text-muted">
        Only your first theory for each case counts, so think before you submit.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Loading…</p>}>
        <LeaderboardTable />
      </Suspense>
    </main>
  );
}
