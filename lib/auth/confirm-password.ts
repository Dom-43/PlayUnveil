import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { isRateLimited, refundAttempt } from "@/lib/rate-limit";

export type PasswordResult = "ok" | "wrong" | "too-many";

// Asks for the password again before something serious: being logged in isn't enough, because the
// session could be stolen or the computer left open. The user id must come from the session.
// Every form that uses this shares ONE limit, so a second form doesn't mean extra guesses.
export async function confirmPassword(userId: string, password: string): Promise<PasswordResult> {
  if (password.length === 0 || password.length > 128) {
    return "wrong"; // never feed a huge input to Argon2
  }
  const key = `confirm-password:${userId}`;
  if (await isRateLimited(key, 5, 15 * 60)) {
    return "too-many";
  }
  const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  if (!account || !(await verifyPassword(account.passwordHash, password))) {
    return "wrong";
  }
  await refundAttempt(key); // only wrong guesses use up the limit
  return "ok";
}
