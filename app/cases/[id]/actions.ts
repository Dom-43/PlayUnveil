"use server";

import { canPlay, getPublicCase } from "@/lib/cases";
import { getSolution } from "@/lib/cases/solutions";
import { getCurrentUser } from "@/lib/auth/session";
import { getBoughtHintIds, getInterrogation, recordHintPurchase, saveExchange, saveSubmission } from "@/lib/progress";
import { getClientIpHash, isRateLimited } from "@/lib/rate-limit";
import { addGuestHint, getGuestHintIds } from "@/lib/guest";
import { mentionsSelfHarm } from "@/lib/safety";
import { scheduleCleanup } from "@/lib/cleanup";
import { logSecurityEvent } from "@/lib/security-log";
import { judgeMotive } from "@/lib/ai-judge";
import { askSuspectAI } from "@/lib/ai-suspect";
import { usageRecorder } from "@/lib/ai-usage";
import { getCharacterSheet, GUEST_QUESTIONS_PER_DAY, QUESTIONS_PER_CASE } from "@/lib/cases/interrogations";

const LOCKED = "Sign up to play this case.";

export type JudgeResult = {
  error?: string;
  who?: number;
  why?: number;
  where?: number;
  hintPenalty?: number;
  total?: number;
  feedback?: string;
  support?: boolean; // show the support notice instead of a result
};

export async function submitAnswer(
  _previous: JudgeResult | null,
  formData: FormData,
): Promise<JudgeResult> {
  scheduleCleanup();

  // 0. Who's playing? Taken from the session on the server, never from the form. null = guest.
  const user = await getCurrentUser();

  // 1. Read what the player sent. Never trust it.
  const caseId = String(formData.get("caseId") ?? "");
  const who = String(formData.get("who") ?? "");
  const where = String(formData.get("where") ?? "");
  const why = String(formData.get("why") ?? "").trim();

  // 2. Validate it, including whether this player may play this case at all.
  const caseFile = getPublicCase(caseId);
  const solution = getSolution(caseId);
  if (!caseFile || !solution) {
    return { error: "That case doesn't exist." };
  }
  if (!canPlay(caseFile, user !== null)) {
    return { error: LOCKED };
  }
  if (!caseFile.suspects.some((s) => s.id === who)) {
    return { error: "Choose one of the suspects." };
  }
  if (!caseFile.locations.some((l) => l.id === where)) {
    return { error: "Choose one of the locations." };
  }
  if (why.length < 5 || why.length > 500) {
    return { error: "Explain the motive in 5 to 500 characters." };
  }
  
  // Safety first, before any limit or AI call. Nothing is saved.
  if (mentionsSelfHarm(why)) {
    // Counted for the dashboard, but never linked to a player or IP.
    await logSecurityEvent("wellbeing_flag", { detail: "answer-phrase", withIp: false });
    return { support: true };
  }

  // Players are limited per account, guests per IP address (and more tightly).
  const limited = user
    ? await isRateLimited(`answer:${user.id}`, 10, 10 * 60)
    : await isRateLimited(`answer-ip:${await getClientIpHash()}`, 5, 10 * 60);
  if (limited) {
    return { error: "Too many attempts. Wait 10 minutes and try again." };
  }

  // 3. Score it. WHO and WHERE are exact matches.
  const whoPoints = who === solution.culpritId ? caseFile.points.who : 0;
  const wherePoints = where === solution.locationId ? caseFile.points.where : 0;

  // Site-wide safety net: at most 300 AI judge calls per day across ALL players,
  // so many accounts together still can't run up a big bill.
  if (await isRateLimited("ai-judge-daily", 300, 24 * 60 * 60)) {
    return { error: "The judge has closed for today. Try again tomorrow." };
  }

  // WHY is marked by the AI judge. The AI only picks full, half or none; the points are decided here.
  const mark = await judgeMotive(solution, why, usageRecorder("judge"));
  if (!mark) {
    await logSecurityEvent("ai_unavailable", { detail: "judge" });
    return { error: "The judge is unavailable right now. Try again in a minute." };
  }
  if (mark.wellbeingConcern) {
    await logSecurityEvent("wellbeing_flag", { detail: "answer-ai", withIp: false });
    return { support: true };
  }

  const whyPoints =
    mark.verdict === "full" ? caseFile.points.why : mark.verdict === "half" ? Math.floor(caseFile.points.why / 2) : 0;

  // 4. Subtract the hints this player bought: from the database for players, the cookie for guests.
  const bought = user ? await getBoughtHintIds(user.id, caseId) : await getGuestHintIds(caseId);
  const hintPenalty = caseFile.hints
    .filter((h) => bought.includes(h.id))
    .reduce((sum, h) => sum + h.cost, 0);

  const earned = whoPoints + whyPoints + wherePoints;
  const max = caseFile.points.who + caseFile.points.why + caseFile.points.where;
  const total = Math.max(0, earned - hintPenalty);

  // 5. Save the attempt, for players only. Guests' answers are never stored.
  if (user) {
    await saveSubmission({
      userId: user.id,
      caseId,
      whoAnswer: who,
      whereAnswer: where,
      whyAnswer: why,
      whoPoints,
      whyPoints,
      wherePoints,
      hintPenalty,
      total,
    });
  }

  return {
    who: whoPoints,
    why: whyPoints,
    where: wherePoints,
    hintPenalty,
    total,
    feedback: earned === max ? `Case closed. Perfect score! ${mark.feedback}` : `Not quite. ${mark.feedback}`,
  };
}

export type HintResult = {
  error?: string;
  text?: string;
};

export async function buyHint(caseId: string, hintId: string): Promise<HintResult> {
  const user = await getCurrentUser();

  const caseFile = getPublicCase(caseId);
  if (!caseFile || !canPlay(caseFile, user !== null)) {
    return { error: LOCKED };
  }

  const limited = user
    ? await isRateLimited(`hint:${user.id}`, 30, 60)
    : await isRateLimited(`hint-ip:${await getClientIpHash()}`, 30, 60);
  if (limited) {
    return { error: "Slow down. Try again in a minute." };
  }

  // Validate: the hint must exist in this case's (secret) solution.
  const solution = getSolution(caseId);
  const hint = solution?.hints.find((h) => h.id === hintId);
  if (!hint) {
    return { error: "That hint doesn't exist." };
  }

  if (user) {
    await recordHintPurchase(user.id, caseId, hintId);
  } else {
    await addGuestHint(caseId, hintId);
  }
  return { text: hint.text };
}

export type AskResult = {
  error?: string;
  answer?: string;
  questionsLeft?: number;
  support?: boolean; // show the support notice instead of a reply
};

export async function askSuspect(caseId: string, suspectId: string, question: string): Promise<AskResult> {
  const user = await getCurrentUser();

  // Validate: a case this player may play, a suspect who can be questioned, and a sensible question.
  const caseFile = getPublicCase(caseId);
  if (!caseFile || !canPlay(caseFile, user !== null)) {
    return { error: LOCKED };
  }
  const suspect = caseFile.suspects.find((s) => s.id === suspectId);
  const sheet = getCharacterSheet(caseId, suspectId);
  if (!suspect || !sheet) {
    return { error: "You can't question that person." };
  }
  const text = String(question ?? "").trim();
  if (text.length < 2 || text.length > 300) {
    return { error: "Ask a question of 2 to 300 characters." };
  }

  // Safety first, before any limit or AI call. Nothing is saved and no question is used up.
  if (mentionsSelfHarm(text)) {
    await logSecurityEvent("wellbeing_flag", { detail: "question-phrase", withIp: false });
    return { support: true };
  }

  if (!user) {
    // Guests: a few one-off questions a day per IP address. The suspect gets NO earlier conversation,
    // so there's no history the browser could send back and forge.
    if (await isRateLimited(`guest-ask:${await getClientIpHash()}`, GUEST_QUESTIONS_PER_DAY, 24 * 60 * 60)) {
      return { error: `Guests can ask ${GUEST_QUESTIONS_PER_DAY} questions a day. Sign up for full interrogations.`, questionsLeft: 0 };
    }
    if (await isRateLimited("ai-suspect-daily", 300, 24 * 60 * 60)) {
      return { error: "The suspects have gone home for today. Try again tomorrow." };
    }
    const reply = await askSuspectAI(sheet, suspect.name, [], text, usageRecorder("suspect"));
    if (!reply) {
      await logSecurityEvent("ai_unavailable", { detail: "suspect" });
      return { error: "The suspect didn't answer. Try again in a minute." };
    }
    if (reply.wellbeing) {
    await logSecurityEvent("wellbeing_flag", { detail: "question-ai", withIp: false });
      return { support: true };
    }
    return { answer: reply.text };
  }

  if (await isRateLimited(`ask:${user.id}`, 20, 10 * 60)) {
    return { error: "Slow down. Try again in a few minutes." };
  }

  // The question limit is counted from the database, never trusted from the browser.
  const history = await getInterrogation(user.id, caseId);
  const asked = history.filter((line) => line.role === "player").length;
  if (asked >= QUESTIONS_PER_CASE) {
    return { error: "You've used all your questions for this case.", questionsLeft: 0 };
  }

  if (await isRateLimited("ai-suspect-daily", 300, 24 * 60 * 60)) {
    return { error: "The suspects have gone home for today. Try again tomorrow." };
  }

  const reply = await askSuspectAI(
    sheet,
    suspect.name,
    history.filter((line) => line.suspectId === suspectId),
    text,
    usageRecorder("suspect"),
  );
  if (!reply) {
    // Fail closed: nothing saved, so the question isn't used up.
    await logSecurityEvent("ai_unavailable", { detail: "suspect" });
    return { error: "The suspect didn't answer. Try again in a minute." };
  }
  if (reply.wellbeing) {
    // Not saved, and the question isn't used up.
    await logSecurityEvent("wellbeing_flag", { detail: "question-ai", withIp: false });
    return { support: true };
  }

  await saveExchange(user.id, caseId, suspectId, text, reply.text);
  return { answer: reply.text, questionsLeft: QUESTIONS_PER_CASE - asked - 1 };
}


