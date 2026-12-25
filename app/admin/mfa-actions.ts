"use server";

import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { adminMfa, adminRecoveryCodes, users } from "@/lib/db/schema";
import { requireAdminForMfa } from "@/lib/auth/admin";
import {
  checkTotp,
  decryptSecret,
  encryptSecret,
  hashRecoveryCode,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUri,
  toBase32,
} from "@/lib/auth/mfa";
import { verifyPassword } from "@/lib/auth/password";
import { markCurrentSessionMfaVerified } from "@/lib/auth/session";
import { isRateLimited } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

// Strict limits on code guesses, per admin: 5 per 15 minutes and 20 per day. A random guess has
// about a 1 in 330,000 chance, so 20 a day would take many years to get lucky (and needs the password too).
async function tooManyCodeAttempts(userId: string): Promise<boolean> {
  return (
    (await isRateLimited(`mfa:${userId}`, 5, 15 * 60)) ||
    (await isRateLimited(`mfa-day:${userId}`, 20, 24 * 60 * 60))
  );
}
const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

// null if the secret can't be decrypted: usually a missing or changed MFA_ENCRYPTION_KEY.
function readSecret(secretEncrypted: string, userId: string): Buffer | null {
  try {
    return decryptSecret(secretEncrypted, userId);
  } catch {
    console.error(
      "Two-factor secret could not be decrypted. Check MFA_ENCRYPTION_KEY.",
    );
    return null;
  }
}

// ---------- Setup ----------

export type SetupKeyState = { secret?: string; uri?: string; error?: string };

// Step 1: make a new secret and show it once. Saved encrypted, and not switched on until a code proves
// the phone has it. Starting again replaces an unfinished setup, never a finished one.
export async function beginMfaSetup(): Promise<SetupKeyState> {
  const gate = await requireAdminForMfa();
  if (gate.status !== "needs-setup") {
    redirect("/admin");
  }
  if (await isRateLimited(`mfa-setup:${gate.user.id}`, 5, 15 * 60)) {
    return { error: TOO_MANY };
  }
  const secret = newTotpSecret();
  const secretEncrypted = encryptSecret(secret, gate.user.id);
  await db
    .insert(adminMfa)
    .values({ userId: gate.user.id, secretEncrypted })
    .onConflictDoUpdate({
      target: adminMfa.userId,
      set: { secretEncrypted, lastUsedStep: 0 },
      where: isNull(adminMfa.enabledAt),
    });

  const base32 = toBase32(secret);
  return { secret: base32, uri: otpauthUri(base32, gate.user.username) };
}

export type ConfirmSetupState = { recoveryCodes?: string[]; error?: string };

// Step 2: the admin types their password and a code from the app. The password stops someone who
// only has a stolen session (not the password) from linking their own phone.
export async function confirmMfaSetup(
  _previous: ConfirmSetupState | null,
  formData: FormData,
): Promise<ConfirmSetupState> {
  const gate = await requireAdminForMfa();
  if (gate.status !== "needs-setup") {
    redirect("/admin");
  }
  const userId = gate.user.id;
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const password = String(formData.get("password") ?? "");
  if (password.length === 0 || password.length > 128) {
    return { error: "That password or code is wrong." };
  }
  if (await tooManyCodeAttempts(userId)) {
    return { error: TOO_MANY };
  }

  const [account] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId));
  const [pending] = await db
    .select({ secretEncrypted: adminMfa.secretEncrypted })
    .from(adminMfa)
    .where(and(eq(adminMfa.userId, userId), isNull(adminMfa.enabledAt)));
  if (!account || !pending) {
    return { error: "Start the setup again." };
  }

  const passwordOk = await verifyPassword(account.passwordHash, password);
  const secret = readSecret(pending.secretEncrypted, userId);
  const step = secret ? checkTotp(secret, code, 0) : null;
  if (!passwordOk || step === null) {
    await logSecurityEvent("mfa_failed", { userId, detail: "setup" });
    return { error: "That password or code is wrong." };
  }

  // Switch it on, replace any old recovery codes, and count this session as checked, all at once.
  const recoveryCodes = newRecoveryCodes();
  const enabled = await db.transaction(async (tx) => {
    const rows = await tx
      .update(adminMfa)
      .set({ enabledAt: sql`now()`, lastUsedStep: step })
      .where(and(eq(adminMfa.userId, userId), isNull(adminMfa.enabledAt)))
      .returning({ userId: adminMfa.userId });
    if (rows.length === 0) {
      return false;
    }
    await tx
      .delete(adminRecoveryCodes)
      .where(eq(adminRecoveryCodes.userId, userId));
    await tx
      .insert(adminRecoveryCodes)
      .values(
        recoveryCodes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })),
      );
    return true;
  });
  if (!enabled) {
    return { error: "Start the setup again." };
  }
  await markCurrentSessionMfaVerified();
  await logSecurityEvent("mfa_enabled", { userId });
  // Shown once, now. Only their hashes are kept.
  return { recoveryCodes };
}

// ---------- Checking a code ----------

export type VerifyState = { error?: string };

export async function verifyMfa(
  _previous: VerifyState | null,
  formData: FormData,
): Promise<VerifyState> {
  const gate = await requireAdminForMfa();
  if (gate.status === "needs-setup") {
    redirect("/admin/setup");
  }
  if (gate.status === "ok") {
    redirect("/admin");
  }
  const userId = gate.user.id;
  const input = String(formData.get("code") ?? "")
    .trim()
    .slice(0, 40);
  if (await tooManyCodeAttempts(userId)) {
    return { error: TOO_MANY };
  }

  const usedRecoveryCode = !/^\d{3}\s?\d{3}$/.test(input);
  let passed = false;

  if (!usedRecoveryCode) {
    const [row] = await db
      .select({
        secretEncrypted: adminMfa.secretEncrypted,
        lastUsedStep: adminMfa.lastUsedStep,
      })
      .from(adminMfa)
      .where(eq(adminMfa.userId, userId));
    const secret = row ? readSecret(row.secretEncrypted, userId) : null;
    const step =
      row && secret
        ? checkTotp(secret, input.replace(/\s/g, ""), row.lastUsedStep)
        : null;
    if (step !== null) {
      // Claim the step in one statement. If two requests race with the same code, only one wins.
      const claimed = await db
        .update(adminMfa)
        .set({ lastUsedStep: step })
        .where(
          and(eq(adminMfa.userId, userId), lt(adminMfa.lastUsedStep, step)),
        )
        .returning({ userId: adminMfa.userId });
      passed = claimed.length === 1;
    }
  } else {
    // A recovery code: each works once. Marked used in the same statement that checks it.
    const used = await db
      .update(adminRecoveryCodes)
      .set({ usedAt: sql`now()` })
      .where(
        and(
          eq(adminRecoveryCodes.userId, userId),
          eq(adminRecoveryCodes.codeHash, hashRecoveryCode(input)),
          isNull(adminRecoveryCodes.usedAt),
        ),
      )
      .returning({ id: adminRecoveryCodes.id });
    passed = used.length === 1;
  }

  if (!passed) {
    await logSecurityEvent("mfa_failed", {
      userId,
      detail: usedRecoveryCode ? "recovery" : "code",
    });
    return {
      error:
        "That code didn't work. Codes change every 30 seconds and each works once.",
    };
  }
  await markCurrentSessionMfaVerified();
  await logSecurityEvent(
    usedRecoveryCode ? "mfa_recovery_used" : "mfa_success",
    { userId },
  );
  redirect("/admin");
}
