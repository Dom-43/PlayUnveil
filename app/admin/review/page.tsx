import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listCasesForReview, listReportedCases } from "@/lib/community/review";

export const metadata = { title: "Review queue · Unveil" };

const DONE: Record<string, string> = {
  approve: "Case approved and published.",
  reject: "Case sent back to its author.",
  remove: "Case removed.",
  dismiss: "Reports dismissed. The case stays as it is.",
  restore: "Case restored and public again. Its reports are closed.",
};
const date = (d: Date | null) =>
  d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "";

async function Queue({ searchParams }: Pick<PageProps<"/admin/review">, "searchParams">) {
  await requireAdmin();
  const { done } = await searchParams;
  const [{ pending, published }, reported] = await Promise.all([listCasesForReview(), listReportedCases()]);

  return (
    <>
      <h1 className="display mt-6 text-4xl reveal">Review queue</h1>
      {typeof done === "string" && DONE[done] && <p className="card mt-4 text-sm">{DONE[done]}</p>}

      <h2 className="section-title">Reported ({reported.length})</h2>
      {reported.length === 0 ? (
        <p className="mt-4 text-muted">No open reports.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {reported.map((c) => (
            <li key={c.id} className="card border-accent/50">
              <Link href={`/admin/review/${c.id}`} prefetch={false} className="font-semibold break-words hover:underline">
                {c.title}
              </Link>
              <p className="mt-1 text-sm text-muted">
                {c.openReports} open report{c.openReports === 1 ? "" : "s"} · {c.status} · by {c.author} · first reported{" "}
                {date(new Date(c.firstReportedAt))} UTC
              </p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Waiting for review ({pending.length})</h2>
      {pending.length === 0 ? (
        <p className="mt-4 text-muted">Nothing to review.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {pending.map((c) => (
            <li key={c.id} className="card">
              <Link href={`/admin/review/${c.id}`} prefetch={false} className="font-semibold hover:underline">
                {c.title}
              </Link>
              <p className="mt-1 text-sm text-muted">
                by {c.author} · sent {date(c.submittedAt)} UTC
              </p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Published ({published.length})</h2>
      {published.length === 0 ? (
        <p className="mt-4 text-muted">No published community cases yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {published.map((c) => (
            <li key={c.id} className="card">
              <Link href={`/admin/review/${c.id}`} prefetch={false} className="font-semibold hover:underline">
                {c.title}
              </Link>
              <p className="mt-1 text-sm text-muted">
                by {c.author} · published {date(c.publishedAt)} UTC
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ReviewQueuePage(props: PageProps<"/admin/review">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/admin" prefetch={false} className="back-link">
        ← Dashboard
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Queue searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
