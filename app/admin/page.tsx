import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getDashboardStats } from "@/lib/admin-stats";
import { isRateLimited } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import type { SecurityEventType } from "@/lib/db/schema";

export const metadata = {
  title: "Admin · Unveil",
  robots: { index: false, follow: false },
};

// Plain-English names for the event types, in the order they're shown.
const EVENT_LABELS: Record<SecurityEventType, string> = {
  login_failed: "Failed logins",
  login_success: "Successful logins",
  signup: "Sign-ups",
  rate_limited: "Rate-limit hits",
  delete_password_wrong: "Wrong password on account deletion",
  account_deleted: "Accounts deleted",
  wellbeing_flag: "Wellbeing flags",
  ai_unavailable: "AI unavailable",
  admin_view: "Admin dashboard views",
  mfa_enabled: "Two-factor turned on",
  mfa_success: "Two-factor checks passed",
  mfa_failed: "Two-factor checks failed",
  mfa_recovery_used: "Recovery codes used",
  breach_check_unavailable: "Breach check unavailable",
  community_submitted: "Cases sent for review",
  community_approved: "Cases approved",
  community_rejected: "Cases sent back",
  community_removed: "Cases removed",
  community_reported: "Cases reported",
  community_reports_dismissed: "Reports dismissed",
  community_paused: "Cases paused by reports",
  community_restored: "Cases restored",
  login_banned: "Suspended players trying to log in",
  user_banned: "Players suspended",
  user_unbanned: "Suspensions lifted",
  user_deleted: "Accounts deleted by an admin",
  data_downloaded: "Data downloads",
  download_password_wrong: "Wrong password on data download",
};
// Event types that are worth a second look when they appear.
const NOTABLE = new Set<SecurityEventType>([
  "login_failed",
  "rate_limited",
  "delete_password_wrong",
  "download_password_wrong",
  "ai_unavailable",
  "wellbeing_flag",
  "mfa_failed",
  "breach_check_unavailable",
  "mfa_recovery_used",
  "community_removed",
  "community_reported",
  "community_paused",
  "user_deleted",
]);

const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
const num = (n: number) => n.toLocaleString("en-GB");
const time = (d: Date) =>
  d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });

async function AdminHome() {
  // Second lock: checked again here, even though proxy.ts already checked.
  const admin = await requireAdmin();
  // Audit trail: an admin opened the dashboard. At most once per 10 minutes per admin, because one
  // visit can render the page more than once. (Admin ACTIONS, from Step 31, are logged every time.)
  if (
    !(await isRateLimited(`admin-view-log:${admin.id}`, 1, 10 * 60, {
      logHit: false,
    }))
  ) {
    await logSecurityEvent("admin_view", { userId: admin.id });
  }
  const { counts, spend, caps, events, warnings, pendingReviews, openReports } = await getDashboardStats();
  const features = ["judge", "suspect", "community"] as const;

  return (
    <>
      <h1 className="display mt-6 text-4xl reveal">Security dashboard</h1>
      <p className="mt-2 text-muted">
        Signed in as <span className="font-semibold">{admin.username}</span>{" "}
        (admin). All times are UTC.
      </p>

      {/* Warnings first: the reason to open this page. */}
      <div className="mt-8 space-y-3">
        {warnings.length === 0 ? (
          <p className="card text-sm text-muted">All quiet. No warnings.</p>
        ) : (
          warnings.map((w) => (
            <p
              key={w.text}
              role={w.level === "alert" ? "alert" : undefined}
              className={`card text-sm ${w.level === "alert" ? "border-accent/70 text-paper" : "text-muted"}`}
            >
              <span
                className={`mr-2 font-semibold ${w.level === "alert" ? "text-accent" : ""}`}
              >
                {w.level === "alert" ? "Warning:" : "Note:"}
              </span>
              {w.text}
            </p>
          ))
        )}
      </div>

      <h2 className="section-title">Community cases</h2>
      <p className="card text-sm">
        {pendingReviews === 0 ? "No cases waiting for review." : `${pendingReviews} case${pendingReviews === 1 ? "" : "s"} waiting for review.`}{" "}
        {openReports > 0 && `${openReports} open report${openReports === 1 ? "" : "s"}.`}{" "}
        <Link href="/admin/review" prefetch={false} className="underline">
          Open the review queue
        </Link>
      </p>

      <h2 className="section-title">Players</h2>
      <p className="card text-sm">
        Look up an account, or suspend one.{" "}
        <Link href="/admin/users" prefetch={false} className="underline">
          Open players
        </Link>
      </p>

      <h2 className="section-title">AI usage</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {caps.map((cap) => (
          <div key={cap.feature} className="card">
            <p className="eyebrow">AI {cap.feature}: daily cap</p>
            <p className="mt-2 text-2xl font-semibold">
              {cap.used}{" "}
              <span className="text-base text-muted">/ {cap.limit}</span>
            </p>
            <div className="mt-3 h-1.5 rounded-full bg-line" aria-hidden>
              <div
                className="h-1.5 rounded-full bg-accent"
                style={{ width: `${(cap.used / cap.limit) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              {cap.resetAt
                ? `Resets ${time(cap.resetAt)}`
                : "No calls in the current window"}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="eyebrow">
            <tr>
              <th className="py-2 pr-4">Feature</th>
              <th className="py-2 pr-4 text-right">Calls today</th>
              <th className="py-2 pr-4 text-right">Cost today</th>
              <th className="py-2 pr-4 text-right">Calls, 7 days</th>
              <th className="py-2 text-right">Cost, 7 days</th>
            </tr>
          </thead>
          <tbody>
            {features.map((f) => (
              <tr key={f} className="border-t border-line">
                <td className="py-2 pr-4 capitalize">{f}</td>
                <td className="py-2 pr-4 text-right">
                  {num(spend.today[f].calls)}
                </td>
                <td className="py-2 pr-4 text-right">
                  {usd(spend.today[f].costUsd)}
                </td>
                <td className="py-2 pr-4 text-right">
                  {num(spend.week[f].calls)}
                </td>
                <td className="py-2 text-right">
                  {usd(spend.week[f].costUsd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Estimates from token counts. The real bill is in the Anthropic Console.
      </p>

      <h2 className="section-title">Security events</h2>
      <table className="w-full text-left text-sm">
        <thead className="eyebrow">
          <tr>
            <th className="py-2 pr-4">Event</th>
            <th className="py-2 pr-4 text-right">24 hours</th>
            <th className="py-2 text-right">7 days</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(EVENT_LABELS) as SecurityEventType[]).map((type) => (
            <tr key={type} className="border-t border-line">
              <td className="py-2 pr-4">{EVENT_LABELS[type]}</td>
              <td
                className={`py-2 pr-4 text-right ${NOTABLE.has(type) && counts[type].last24h > 0 ? "text-accent" : ""}`}
              >
                {num(counts[type].last24h)}
              </td>
              <td className="py-2 text-right">{num(counts[type].last7d)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="section-title">Recent events</h2>
      {events.length === 0 ? (
        <p className="text-sm text-muted">No events in the last 30 days.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="eyebrow">
              <tr>
                <th className="py-2 pr-4">When</th>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">Detail</th>
                <th className="py-2 pr-4">Player</th>
                <th className="py-2">IP (hash)</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="whitespace-nowrap py-2 pr-4 text-muted">
                    {time(e.createdAt)}
                  </td>
                  <td
                    className={`py-2 pr-4 ${NOTABLE.has(e.type) ? "text-accent" : ""}`}
                  >
                    {EVENT_LABELS[e.type] ?? e.type}
                  </td>
                  {/* Plain text only: React escapes these, so a crafted value can't run as code. */}
                  <td className="py-2 pr-4 text-muted">{e.detail ?? "—"}</td>
                  <td className="py-2 pr-4">
                    {e.username ?? <span className="text-muted">—</span>}
                  </td>
                  <td className="py-2 font-mono text-xs text-muted">
                    {e.ipHash ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        The last 30 events. Events are kept for 30 days.
      </p>
    </>
  );
}

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <Link href="/" className="back-link">
        ← All cases
      </Link>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <AdminHome />
      </Suspense>
    </main>
  );
}
