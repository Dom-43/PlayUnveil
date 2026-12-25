"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { getPlayableSecret } from "@/lib/community/play";
import { judgeCommunityMotive } from "@/lib/ai-judge";
import { usageRecorder } from "@/lib/ai-usage";
import { isRateLimited } from "@/lib/rate-limit";
import { mentionsSelfHarm } from "@/lib/safety";
import { logSecurityEvent } from "@/lib/security-log";
import { checkReportNote, isReportReason, reportCase } from "@/lib/community/report";

// Fixed points for every community case. Community cases are never ranked and attempts are not saved.
const COMMUNITY_POINTS = { who: 40, why: 40, where: 20 } as const;

export type CommunityResult = {
  error?: string;
  who?: number;
  why?: number;
  where?: number;
  total?: number;
  solved?: boolean;
  explanation?: string; // the author's full story, only after a perfect score
  support?: boolean;
};

export async function submitCommunityAnswer(
  _previous: CommunityResult | null,
  formData: FormData,
): Promise<CommunityResult> {
  // Members only: community cases cost AI calls, so every attempt is tied to an account.
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Log in to play community cases." };
  }

  const caseId = String(formData.get("caseId") ?? "");
  const who = String(formData.get("who") ?? "");
  const where = String(formData.get("where") ?? "");
  const why = String(formData.get("why") ?? "").trim();

  // Read the case and its answer in one go, and only if it's published RIGHT NOW.
  const found = await getPlayableSecret(caseId);
  if (!found) {
    return { error: "This case isn't available any more." };
  }
  if (found.authorId === user.id) {
    return { error: "You can't play your own case." };
  }
  if (!found.content.suspects.some((s) => s.id === who)) {
    return { error: "Choose one of the suspects." };
  }
  if (!found.content.locations.some((l) => l.id === where)) {
    return { error: "Choose one of the locations." };
  }
  if (why.length < 5 || why.length > 500) {
    return { error: "Explain the motive in 5 to 500 characters." };
  }

  // Safety first, before any limit or AI call. Nothing is saved.
  if (mentionsSelfHarm(why)) {
    await logSecurityEvent("wellbeing_flag", { detail: "community-phrase", withIp: false });
    return { support: true };
  }

  // Per player: 10 tries per 10 minutes and 30 per day.
  if (
    (await isRateLimited(`community-answer:${user.id}`, 10, 10 * 60)) ||
    (await isRateLimited(`community-answer-day:${user.id}`, 30, 24 * 60 * 60))
  ) {
    return { error: "You've sent a lot of answers. Try again later." };
  }

  const whoPoints = who === found.secret.culpritId ? COMMUNITY_POINTS.who : 0;
  const wherePoints = where === found.secret.locationId ? COMMUNITY_POINTS.where : 0;

  // Site-wide cap for community cases, separate from the main game's, so they can't use up its budget.
  if (await isRateLimited("ai-community-daily", 100, 24 * 60 * 60)) {
    return { error: "The judge for community cases has closed for today. Try again tomorrow." };
  }

  const mark = await judgeCommunityMotive(found.secret, why, usageRecorder("community"));
  if (!mark) {
    await logSecurityEvent("ai_unavailable", { detail: "community-judge" });
    return { error: "The judge is unavailable right now. Try again in a minute." };
  }
  if (mark.wellbeingConcern) {
    await logSecurityEvent("wellbeing_flag", { detail: "community-ai", withIp: false });
    return { support: true };
  }

  // The AI only picked full, half or none. The points are decided here.
  const whyPoints =
    mark.verdict === "full" ? COMMUNITY_POINTS.why : mark.verdict === "half" ? COMMUNITY_POINTS.why / 2 : 0;
  const total = whoPoints + whyPoints + wherePoints;
  const solved = total === COMMUNITY_POINTS.who + COMMUNITY_POINTS.why + COMMUNITY_POINTS.where;

  return {
    who: whoPoints,
    why: whyPoints,
    where: wherePoints,
    total,
    solved,
    explanation: solved ? found.secret.explanation : undefined,
  };
}

export type ReportResult = { error?: string; done?: boolean };

const REPORT_MESSAGES = {
  "not-found": "This case isn't available any more.",
  "own-case": "You can't report your own case.",
  already: "You've already reported this case. Thanks, we'll look at it.",
} as const;

// A player reports a published case. Members only; the reporter is never shown to the author.
export async function reportCommunityCase(_previous: ReportResult | null, formData: FormData): Promise<ReportResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Log in to report a case." };
  }
  const caseId = String(formData.get("caseId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!isReportReason(reason)) {
    return { error: "Choose a reason." };
  }
  const noteProblem = checkReportNote(note);
  if (noteProblem) {
    return { error: noteProblem };
  }
  // At most 5 reports per player per day, so one account can't flood the queue.
  if (await isRateLimited(`community-report:${user.id}`, 5, 24 * 60 * 60)) {
    return { error: "You've sent a lot of reports today. Try again tomorrow." };
  }

  const outcome = await reportCase(caseId, user.id, reason, note);
  if (outcome !== "ok" && outcome !== "paused") {
    return { error: REPORT_MESSAGES[outcome] };
  }
  // The case id and reason label only: never the note.
  await logSecurityEvent("community_reported", { userId: user.id, detail: `${caseId}:${reason}`.slice(0, 50) });
  if (outcome === "paused") {
    // The system paused it, not this player, so no user id.
    await logSecurityEvent("community_paused", { detail: caseId });
  }
  return { done: true };
}
