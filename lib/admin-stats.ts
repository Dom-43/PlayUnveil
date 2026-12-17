import "server-only";
import { count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  aiUsage,
  communityCases,
  communityReports,
  rateLimits,
  securityEventTypes,
  securityEvents,
  users,
  type SecurityEventType,
} from "@/lib/db/schema";
import { estimateCostUsd, hasKnownPrice } from "@/lib/ai-pricing";

// The site-wide AI caps set in app/cases/[id]/actions.ts and app/community/[id]/actions.ts. Keep these numbers the same as there.
const AI_DAILY_CAPS = {
  judge: { key: "ai-judge-daily", limit: 300 },
  suspect: { key: "ai-suspect-daily", limit: 300 },
  community: { key: "ai-community-daily", limit: 100 },
};

// When to show a warning on the dashboard. Tuned for a small beta: change them as the site grows.
const WARN = {
  failedLogins24h: 50, // more than normal mistyping: maybe password guessing
  rateLimited24h: 20, // many people (or one bot) hitting the limits
  aiUnavailable24h: 5, // the AI is failing: key, credit or Anthropic outage
  aiCapPercent: 80, // close to a daily AI cap: players will soon see "come back tomorrow"
  spendTodayUsd: 5, // estimated AI spend today
  mfaFailed24h: 3, // wrong two-factor codes: someone may have an admin's password
};

export type Warning = { level: "alert" | "info"; text: string };

// Counts of each event type in the last 24 hours and the last 7 days.
async function eventCounts() {
  const rows = await db
    .select({
      type: securityEvents.type,
      last24h:
        sql<number>`count(*) filter (where ${securityEvents.createdAt} > now() - interval '24 hours')`.mapWith(
          Number,
        ),
      last7d: sql<number>`count(*)`.mapWith(Number),
    })
    .from(securityEvents)
    .where(gte(securityEvents.createdAt, sql`now() - interval '7 days'`))
    .groupBy(securityEvents.type);

  // Every type is listed, even with 0, so a quiet week looks quiet rather than broken.
  const counts = Object.fromEntries(
    securityEventTypes.map((t) => [t, { last24h: 0, last7d: 0 }]),
  ) as Record<SecurityEventType, { last24h: number; last7d: number }>;
  for (const row of rows) {
    counts[row.type] = { last24h: row.last24h, last7d: row.last7d };
  }
  return counts;
}

// AI calls, tokens and estimated cost, for today and the last 7 days (database dates, UTC).
async function aiSpend() {
  const rows = await db
    .select({
      feature: aiUsage.feature,
      model: aiUsage.model,
      isToday: sql<boolean>`${aiUsage.day} = current_date`,
      calls: aiUsage.calls,
      inputTokens: aiUsage.inputTokens,
      outputTokens: aiUsage.outputTokens,
    })
    .from(aiUsage)
    .where(gte(aiUsage.day, sql`current_date - 6`));

  const empty = () => ({
    calls: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
  });
  const totals = {
    today: { judge: empty(), suspect: empty(), community: empty() },
    week: { judge: empty(), suspect: empty(), community: empty() },
  };
  const unknownModels = new Set<string>();

  for (const row of rows) {
    if (!hasKnownPrice(row.model)) unknownModels.add(row.model);
    const cost = estimateCostUsd(row.model, row.inputTokens, row.outputTokens);
    for (const bucket of row.isToday
      ? [totals.today, totals.week]
      : [totals.week]) {
      const t = bucket[row.feature];
      t.calls += row.calls;
      t.inputTokens += row.inputTokens;
      t.outputTokens += row.outputTokens;
      t.costUsd += cost;
    }
  }
  return { ...totals, unknownModels: [...unknownModels] };
}

// How much of each daily AI cap is used. The cap is a rolling 24-hour window that starts with the
// first call, so it shows when the window resets too.
async function aiCaps() {
  const result = [];
  for (const [feature, cap] of Object.entries(AI_DAILY_CAPS)) {
    const [row] = await db
      .select({ count: rateLimits.count, resetAt: rateLimits.resetAt })
      .from(rateLimits)
      .where(
        sql`${rateLimits.key} = ${cap.key} and ${rateLimits.resetAt} > now()`,
      );
    result.push({
      feature,
      used: Math.min(row?.count ?? 0, cap.limit),
      limit: cap.limit,
      resetAt: row?.resetAt ?? null,
    });
  }
  return result;
}

// The latest events. Shows the username if the account still exists, and only the start of the
// IP hash: enough to spot the same source repeating, without showing the whole value.
async function recentEvents() {
  const rows = await db
    .select({
      createdAt: securityEvents.createdAt,
      type: securityEvents.type,
      detail: securityEvents.detail,
      username: users.username,
      ipHash: securityEvents.ipHash,
    })
    .from(securityEvents)
    .leftJoin(users, eq(securityEvents.userId, users.id))
    .orderBy(desc(securityEvents.createdAt))
    .limit(30);
  return rows.map((row) => ({
    ...row,
    ipHash: row.ipHash ? row.ipHash.slice(0, 8) : null,
  }));
}

function buildWarnings(
  counts: Awaited<ReturnType<typeof eventCounts>>,
  spend: Awaited<ReturnType<typeof aiSpend>>,
  caps: Awaited<ReturnType<typeof aiCaps>>,
): Warning[] {
  const warnings: Warning[] = [];
  if (counts.login_failed.last24h > WARN.failedLogins24h) {
    warnings.push({
      level: "alert",
      text: `${counts.login_failed.last24h} failed logins in 24 hours. Check the recent events for one username or IP being targeted.`,
    });
  }
  if (counts.rate_limited.last24h > WARN.rateLimited24h) {
    warnings.push({
      level: "alert",
      text: `${counts.rate_limited.last24h} rate-limit hits in 24 hours. Something may be hammering the site.`,
    });
  }
  if (counts.ai_unavailable.last24h > WARN.aiUnavailable24h) {
    warnings.push({
      level: "alert",
      text: `The AI failed ${counts.ai_unavailable.last24h} times in 24 hours. Check the API key, credit balance and Anthropic's status page.`,
    });
  }
  for (const cap of caps) {
    if ((cap.used / cap.limit) * 100 >= WARN.aiCapPercent) {
      warnings.push({
        level: "alert",
        text: `The AI ${cap.feature} has used ${cap.used} of its ${cap.limit} daily calls.`,
      });
    }
  }
  const spendToday = spend.today.judge.costUsd + spend.today.suspect.costUsd + spend.today.community.costUsd;
  if (spendToday > WARN.spendTodayUsd) {
    warnings.push({
      level: "alert",
      text: `Estimated AI spend today is $${spendToday.toFixed(2)}. Check the Anthropic Console.`,
    });
  }
  if (spend.unknownModels.length > 0) {
    warnings.push({
      level: "info",
      text: `No price on file for ${spend.unknownModels.join(", ")}: costed at a high guess. Add it to lib/ai-pricing.ts.`,
    });
  }
  if (counts.mfa_failed.last24h >= WARN.mfaFailed24h) {
    warnings.push({
      level: "alert",
      text: `${counts.mfa_failed.last24h} failed two-factor checks in 24 hours. Someone may know an admin password: change it.`,
    });
  }
  if (counts.mfa_recovery_used.last7d > 0) {
    warnings.push({
      level: "info",
      text: "A recovery code was used this week. If that wasn't you, change your password and reset two-factor.",
    });
  }
  if (counts.breach_check_unavailable.last24h > 0) {
    warnings.push({
      level: "info",
      text: `The breached-password check couldn't run for ${counts.breach_check_unavailable.last24h} sign-up(s) in 24 hours, so those passwords weren't checked. Check Have I Been Pwned's status.`,
    });
  }
  if (counts.wellbeing_flag.last24h > 0) {
    warnings.push({
      level: "info",
      text: `${counts.wellbeing_flag.last24h} wellbeing flag(s) in 24 hours. Those players were shown the support message. No one is identified, by design.`,
    });
  }
  return warnings;
}

// Everything the dashboard shows, read in one go. Admin only: the page calls requireAdmin() first.
export async function getDashboardStats() {
  const [counts, spend, caps, events, [{ pendingReviews }], [{ openReports }]] = await Promise.all([
    eventCounts(),
    aiSpend(),
    aiCaps(),
    recentEvents(),
    db.select({ pendingReviews: count() }).from(communityCases).where(eq(communityCases.status, "pending")),
    db.select({ openReports: count() }).from(communityReports).where(isNull(communityReports.resolvedAt)),
  ]);
  const warnings = buildWarnings(counts, spend, caps);
  if (openReports > 0) {
    // First in the list: a reported case may be harming players right now.
    warnings.unshift({
      level: "alert",
      text: `${openReports} open report${openReports === 1 ? "" : "s"} about community cases. Check the review queue.`,
    });
  }
  return {
    counts,
    spend,
    caps,
    events,
    pendingReviews,
    openReports,
    warnings,
  };
}
