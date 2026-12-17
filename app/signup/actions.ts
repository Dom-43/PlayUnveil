"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session"; 
import { checkPassword, checkUsername } from "@/lib/auth/validation";
import { isPasswordBreached } from "@/lib/auth/breach-check";
import { getClientIpHash, isRateLimited } from "@/lib/rate-limit";
import { scheduleCleanup } from "@/lib/cleanup";
import { logSecurityEvent } from "@/lib/security-log";

export type SignupState = {
  error?: string;
  username?: string; // sent back so the form keeps what was typed (never the password)
};

export async function signup(_previous: SignupState | null, formData: FormData): Promise<SignupState> {
  scheduleCleanup();

  // 1. Read and tidy the input. Usernames are case-insensitive, so store them lowercase.
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  // 2. Validate on the server, whatever the browser already checked.
  if (formData.get("agree") !== "on") {
    return { error: "Please confirm you're 16 or older and agree to the Terms and Privacy policy.", username };
  }
  const usernameError = checkUsername(username);
  if (usernameError) {
    return { error: usernameError, username };
  }
  const passwordError = checkPassword(password, username);
  if (passwordError) {
    return { error: passwordError, username };
  }
  // 3. Limit sign-ups per IP: stops mass account creation and username checking.
  if (await isRateLimited(`signup-ip:${await getClientIpHash()}`, 5, 60 * 60)) {
    return { error: "Too many sign-ups from your network. Try again in an hour.", username };
  }
    // 4. Has this password appeared in a known data breach? Attackers try those first.
  //    If the check service is down, sign-up still works (logged, so it shows on the dashboard).
  const breached = await isPasswordBreached(password);
  if (breached) {
    return {
      error: "This password has appeared in a data breach, so attackers try it first. Please choose a different one.",
      username,
    };
  }
  if (breached === null) {
    await logSecurityEvent("breach_check_unavailable");
  }
  // 5. Is the username free?
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (existing.length > 0) {
    return { error: "That username is taken. Try another one.", username };
  }

  // 6. Hash the password and save the player.
  const passwordHash = await hashPassword(password);
  let userId: string;
  try {
    const [user] = await db.insert(users).values({ username, passwordHash }).returning({ id: users.id });
    userId = user.id;
  } catch {
    // Two people grabbed the same name at the same moment: the database's unique rule caught it.
    return { error: "That username is taken. Try another one.", username };
  }

  // 7. Log them straight in, then send them to the home page.
  await createSession(userId);
  await logSecurityEvent("signup", { userId });
  redirect("/");
}
