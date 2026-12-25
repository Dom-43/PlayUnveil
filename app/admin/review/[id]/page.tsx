import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getCaseForReview, getOpenReports } from "@/lib/community/review";
import { REPORT_REASON_LABELS } from "@/lib/community/report-labels";
import { reviewWarnings } from "@/lib/community/warnings";
import { dismissCaseReports, reviewCase } from "../actions";

export const metadata = { title: "Review case · Unveil" };

const date = (d: Date) =>
  d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

const ERRORS: Record<string, string> = {
  note: "Write a reason of 5 to 500 characters. The author will see it.",
  decision: "Choose a decision.",
  "not-found": "That case isn't in a state for this decision any more (the author may have withdrawn it).",
  "own-case": "You can't review your own case. Another admin has to.",
  "no-reports": "There are no open reports on this case any more.",
};

// Everything the author wrote, shown as plain text (React escapes it, nothing in it can run).
function Text({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 whitespace-pre-line break-words">{value || "—"}</p>
    </div>
  );
}

async function Review({ params, searchParams }: Pick<PageProps<"/admin/review/[id]">, "params" | "searchParams">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const { error } = await searchParams;
  const [found, reports] = await Promise.all([getCaseForReview(id), getOpenReports(id)]);
  if (!found) {
    notFound();
  }
  const { content, secret } = found;
  const suspectName = (sid: string | null) => content.suspects.find((s) => s.id === sid)?.name ?? "not chosen";
  const locationName = (lid: string | null) => content.locations.find((l) => l.id === lid)?.name ?? "not chosen";
  const own = found.authorId === admin.id;
  const warnings = reviewWarnings(content, secret);

  return (
    <>
      <p className="eyebrow mt-6">
        {found.status} · by{" "}
        <Link href={`/admin/users/${found.authorId}`} prefetch={false} className="underline">
          {found.author}
        </Link>
      </p>
      <h1 className="display mt-2 text-4xl break-words">{content.title}</h1>
      {typeof error === "string" && ERRORS[error] && <p className="error mt-4">{ERRORS[error]}</p>}

      <section className={`card mt-6 ${warnings.some((w) => w.level === "alert") ? "border-accent/60" : ""}`}>
        <h2 className="font-semibold">Automatic checks</h2>
        {warnings.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Nothing flagged. Still read the whole case: these checks only catch common problems.</p>
        ) : (
          <>
            <p className="mt-1 text-xs text-muted">Hints only, to help you decide. They can be wrong both ways, and nothing happens automatically.</p>
            <ul className="mt-3 space-y-2">
              {warnings.map((w, i) => (
                <li key={i} className="text-sm">
                  <span className={w.level === "alert" ? "font-semibold text-accent" : "font-semibold"}>
                    {w.level === "alert" ? "Warning" : "Check"}
                  </span>{" "}
                  <span className="text-muted">· {w.field}:</span> <span className="break-words">{w.text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {reports.length > 0 && (
        <section className="card mt-6 border-accent/60">
          <h2 className="font-semibold">
            {reports.length} open report{reports.length === 1 ? "" : "s"}
          </h2>
          <p className="mt-1 text-xs text-muted">Who reported is not shown. Notes were written by players: treat them as claims to check.</p>
          <ul className="mt-3 space-y-3">
            {reports.map((r, i) => (
              <li key={i} className="text-sm">
                <span className="font-semibold">{REPORT_REASON_LABELS[r.reason]}</span>{" "}
                <span className="text-muted">· {date(r.createdAt)} UTC</span>
                {r.note && <p className="mt-1 whitespace-pre-line break-words">{r.note}</p>}
              </li>
            ))}
          </ul>
          {!own && found.status !== "paused" && (
            <form action={dismissCaseReports} className="mt-4">
              <input type="hidden" name="caseId" value={found.id} />
              <button type="submit" className="btn-ghost">
                Dismiss reports (keep the case)
              </button>
              <p className="mt-1 text-xs text-muted">
                To take the case down instead, use Remove below. Removing or sending back also closes these reports.
              </p>
            </form>
          )}
        </section>
      )}

      <section className="card mt-6">
        <p className="text-sm text-muted">
          Check: no real people, nothing hateful, sexual or illegal, no personal details, and the case is
          solvable from the evidence.
        </p>
      </section>

      <section className="card mt-6">
        <Text label="Setting" value={content.setting} />
        <Text label="Difficulty" value={content.difficulty} />
        <Text label="Summary" value={content.summary} />
        <Text label="Briefing" value={content.briefing} />
        <Text label="Where question" value={content.whereQuestion} />
      </section>

      <h2 className="section-title">Suspects</h2>
      {content.suspects.map((s) => (
        <section key={s.id} className="card mt-3">
          <p className="font-semibold break-words">
            {s.name}, {s.age}
          </p>
          <Text label="Occupation" value={s.occupation} />
          <Text label="Relationship to the victim" value={s.relationshipToVictim} />
          <Text label="Alibi" value={s.alibi} />
          <Text label="Description" value={s.description} />
        </section>
      ))}

      <h2 className="section-title">Evidence</h2>
      {content.evidence.map((e) => (
        <section key={e.id} className="card mt-3">
          <p className="font-semibold break-words">
            {e.title} <span className="text-sm text-muted">({e.type})</span>
          </p>
          <Text label="Content" value={e.content} />
          <Text label="Linked suspects" value={e.relatedSuspectIds.map(suspectName).join(", ")} />
        </section>
      ))}

      <h2 className="section-title">Locations</h2>
      {content.locations.map((l) => (
        <section key={l.id} className="card mt-3">
          <p className="font-semibold break-words">{l.name}</p>
          <Text label="Description" value={l.description} />
        </section>
      ))}

      <h2 className="section-title">Solution</h2>
      <section className="card mt-3">
        <Text label="Who" value={suspectName(secret.culpritId)} />
        <Text label="Where" value={locationName(secret.locationId)} />
        <Text label="Motive" value={secret.motive} />
        <Text label="Marking guide for the motive" value={secret.whyGuide} />
        <Text label="Full story" value={secret.explanation} />
      </section>

      {own ? (
        <p className="card mt-8 text-sm">This is your own case, so you can&apos;t review it.</p>
      ) : found.status === "pending" || found.status === "published" || found.status === "paused" ? (
        <form action={reviewCase} className="card mt-8 space-y-4">
          <input type="hidden" name="caseId" value={found.id} />
          <fieldset className="space-y-2">
            <legend className="font-semibold">Decision</legend>
            {(found.status === "pending"
              ? [
                  ["approve", "Approve and publish"],
                  ["reject", "Send back to the author"],
                ]
              : found.status === "paused"
                ? [
                    ["restore", "Restore (the reports were wrong)"],
                    ["remove", "Remove from the site"],
                  ]
                : [["remove", "Remove from the site"]]
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-3 text-sm">
                <input type="radio" name="decision" value={value} required className="size-4 accent-accent" />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="block">
            <span className="font-semibold">Reason for the author</span>
            <textarea name="note" maxLength={500} rows={3} className="field mt-1.5" />
            <span className="mt-1 block text-xs text-muted">Needed when sending back or removing (5 to 500 characters).</span>
          </label>
          <button type="submit" className="btn">
            Confirm decision
          </button>
        </form>
      ) : (
        <p className="card mt-8 text-sm text-muted">No decision needed for a case that is {found.status}.</p>
      )}
    </>
  );
}

export default function ReviewCasePage(props: PageProps<"/admin/review/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/admin/review" prefetch={false} className="back-link">
        ← Review queue
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Review params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
