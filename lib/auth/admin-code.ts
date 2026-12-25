import "server-only";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminMfa, adminRecoveryCodes } from "@/lib/db/schema";
import { checkTotp, decryptSecret, hashRecoveryCode } from "@/lib/auth/mfa";
import { isRateLimited, refundAttempt } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

// Strict limits on code guesses, per admin: 5 per 15 minutes and 20 per day. A random guess has
// about a 1 in 330,000 chance, so 20 a day would take many years to get lucky (and needs the password too).
// Every place that accepts a code shares these counts, so a second form doesn't mean extra guesses.
export async function tooManyCodeAttempts(userId: string): Promise<boolean> {
  return (
    (await isRateLimited(`mfa:${userId}`, 5, 15 * 60)) ||
    (await isRateLimited(`mfa-day:${userId}`, 20, 24 * 60 * 60))
  );
}

// null if the secret can't be decrypted: usually a missing or changed MFA_ENCRYPTION_KEY.
export function readSecret(secretEncrypted: string, userId: string): Buffer | null {
  try {
    return decryptSecret(secretEncrypted, userId);
  } catch {
    console.error("Two-factor secret could not be decrypted. Check MFA_ENCRYPTION_KEY.");
    return null;
  }
}

// Uses up one code from the admin's authenticator app. Each code works once, ever.
async function spendAppCode(userId: string, code: string): Promise<boolean> {
  const [row] = await db
    .select({ secretEncrypted: adminMfa.secretEncrypted, lastUsedStep: adminMfa.lastUsedStep })
    .from(adminMfa)
    // Only a finished setup counts: an unfinished one was never proved to be the admin's phone.
    .where(and(eq(adminMfa.userId, userId), sql`${adminMfa.enabledAt} is not null`));
  const secret = row ? readSecret(row.secretEncrypted, userId) : null;
  const step = row && secret ? checkTotp(secret, code, row.lastUsedStep) : null;
  if (step === null) {
    return false;
  }
  // Claim the step in one statement. If two requests race with the same code, only one wins.
  const claimed = await db
    .update(adminMfa)
    .set({ lastUsedStep: step })
    .where(and(eq(adminMfa.userId, userId), lt(adminMfa.lastUsedStep, step)))
    .returning({ userId: adminMfa.userId });
  return claimed.length === 1;
}

// Uses up one recovery code. Marked used in the same statement that checks it.
async function spendRecoveryCode(userId: string, code: string): Promise<boolean> {
  const used = await db
    .update(adminRecoveryCodes)
    .set({ usedAt: sql`now()` })
    .where(
      and(
        eq(adminRecoveryCodes.userId, userId),
        eq(adminRecoveryCodes.codeHash, hashRecoveryCode(code)),
        isNull(adminRecoveryCodes.usedAt),
      ),
    )
    .returning({ id: adminRecoveryCodes.id });
  return used.length === 1;
}

export type CodeResult = "app-code" | "recovery-code" | "wrong" | "too-many";

// Checks a code typed by an admin. The user id must come from the session, never from the form.
// purpose "login": the 12-hour check, where a recovery code is allowed (lost phone).
// purpose "action": right before a dangerous action. App codes only, so a stolen session alone isn't
// enough, and one leaked recovery code can't be spent on banning people.
export async function checkAdminCode(userId: string, input: string, purpose: "login" | "action"): Promise<CodeResult> {
  if (await tooManyCodeAttempts(userId)) {
    return "too-many";
  }
  const typed = input.trim().slice(0, 40);
  const isAppCode = /^\d{3}\s?\d{3}$/.test(typed);
  let passed = false;
  if (isAppCode) {
    passed = await spendAppCode(userId, typed.replace(/\s/g, ""));
  } else if (purpose === "login") {
    passed = await spendRecoveryCode(userId, typed);
  }
  if (!passed) {
    await logSecurityEvent("mfa_failed", {
      userId,
      detail: purpose === "action" ? "action" : isAppCode ? "code" : "recovery",
    });
    return "wrong";
  }
  // Only wrong guesses should use up the limit, or an admin dealing with six spam accounts locks
  // themselves out. This gives back exactly one attempt, so it never wipes someone else's guesses.
  await refundAttempt(`mfa:${userId}`);
  await refundAttempt(`mfa-day:${userId}`);
  return isAppCode ? "app-code" : "recovery-code";
}
