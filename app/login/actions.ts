"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { getClientIpHash, isRateLimited } from "@/lib/rate-limit";
import { scheduleCleanup } from "@/lib/cleanup";
import { logSecurityEvent } from "@/lib/security-log";


export type LoginState = {
  error?: string;
  username?: string;
};

// One message for every failure, so attackers can't tell which part was wrong.
const GENERIC_ERROR = "Invalid username or password.";

// A real Argon2 hash of a random value, made once. Used to keep failed logins equally slow (see below).
let dummyHash: Promise<string> | undefined;
function getDummyHash() {
  dummyHash ??= hashPassword(crypto.randomUUID());
  return dummyHash;
}

export async function login(_previous: LoginState | null, formData: FormData): Promise<LoginState> {
  scheduleCleanup();

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  // Cheap checks first. Never feed a huge input to Argon2.
  if (username.length === 0 || username.length > 20 || password.length === 0 || password.length > 128) {
    return { error: GENERIC_ERROR, username };
  }
  // Slow down password guessing BEFORE the expensive Argon2 work.
  const ip = await getClientIpHash();
  if (
    (await isRateLimited(`login-ip:${ip}`, 20, 15 * 60)) ||
    (await isRateLimited(`login-user:${username}`, 10, 15 * 60))
  ) {
    return { error: "Too many attempts. Wait 15 minutes and try again.", username };
  }
  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash, bannedAt: users.bannedAt })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (!user) {
    // No such user. Still run Argon2 against a dummy hash, so this answer takes as long as a
    // wrong password would. Otherwise the response time reveals which usernames exist.
    await verifyPassword(await getDummyHash(), password);
    await logSecurityEvent("login_failed", { detail: "unknown-username" });
    return { error: GENERIC_ERROR, username };
  }

  const passwordOk = await verifyPassword(user.passwordHash, password);
  if (!passwordOk) {
    await logSecurityEvent("login_failed", { userId: user.id, detail: "wrong-password" });
    return { error: GENERIC_ERROR, username };
  }

  // Only checked AFTER the right password, so a stranger can't find out who is suspended.
  // They get a session, but getCurrentUser() ignores it: it only opens the /suspended page.
  if (user.bannedAt) {
    await createSession(user.id);
    await logSecurityEvent("login_banned", { userId: user.id });
    redirect("/suspended");
  }
  // A brand-new session on every login (never reuse an old one).
  await createSession(user.id);
  await logSecurityEvent("login_success", { userId: user.id });
  redirect("/");
}

