"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { isRateLimited } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

export type DeleteAccountState = {
  error?: string;
};

export async function deleteAccount(_previous: DeleteAccountState | null, formData: FormData): Promise<DeleteAccountState> {
  // Only ever your own account: the id comes from the session, never from the form.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (formData.get("understand") !== "on") {
    return { error: "Tick the box to confirm you understand this can't be undone." };
  }
  const password = String(formData.get("password") ?? "");
  if (password.length === 0 || password.length > 128) {
    return { error: "That password isn't right." };
  }

  // Stops someone guessing your password through this form.
  if (await isRateLimited(`delete-account:${user.id}`, 5, 15 * 60)) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }

  // Re-authentication: being logged in isn't enough to delete an account; you must prove it's you.
  const [account] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  if (!account || !(await verifyPassword(account.passwordHash, password))) {
    await logSecurityEvent("delete_password_wrong", { userId: user.id });
    return { error: "That password isn't right." };
  }

  // Deleting the user deletes everything linked to it (sessions, hints, answers, interrogations):
  // the database's foreign keys are set to "on delete cascade".
  await db.delete(users).where(eq(users.id, user.id));
  // Not linked to the account: it no longer exists, and we keep nothing about who it was.
  await logSecurityEvent("account_deleted", { withIp: false });
  (await cookies()).delete("session");
  redirect("/");
}
