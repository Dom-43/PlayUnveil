"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { exportAccountData } from "@/lib/account/export";
import { confirmPassword } from "@/lib/auth/confirm-password";
import { getAccountOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isRateLimited } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

// These two actions are the ONLY ones a suspended player may use, so they (and nothing else)
// call getAccountOwner() instead of getCurrentUser().

const WRONG = "That password isn't right.";
const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

export type DeleteAccountState = {
  error?: string;
};

export async function deleteAccount(_previous: DeleteAccountState | null, formData: FormData): Promise<DeleteAccountState> {
  // Only ever your own account: the id comes from the session, never from the form.
  const user = await getAccountOwner();
  if (!user) {
    redirect("/login");
  }
  if (formData.get("understand") !== "on") {
    return { error: "Tick the box to confirm you understand this can't be undone." };
  }
  const password = await confirmPassword(user.id, String(formData.get("password") ?? ""));
  if (password === "too-many") {
    return { error: TOO_MANY };
  }
  if (password === "wrong") {
    await logSecurityEvent("delete_password_wrong", { userId: user.id });
    return { error: WRONG };
  }

  // Deleting the user deletes everything linked to it (sessions, hints, answers, interrogations):
  // the database's foreign keys are set to "on delete cascade".
  await db.delete(users).where(eq(users.id, user.id));
  // Not linked to the account: it no longer exists, and we keep nothing about who it was.
  await logSecurityEvent("account_deleted", { withIp: false });
  (await cookies()).delete("session");
  redirect("/");
}

export type DownloadState = {
  error?: string;
  file?: string; // the JSON text, only ever sent back to the player who asked
};

export async function downloadMyData(_previous: DownloadState | null, formData: FormData): Promise<DownloadState> {
  const user = await getAccountOwner();
  if (!user) {
    redirect("/login");
  }
  const password = await confirmPassword(user.id, String(formData.get("password") ?? ""));
  if (password === "too-many") {
    return { error: TOO_MANY };
  }
  if (password === "wrong") {
    await logSecurityEvent("download_password_wrong", { userId: user.id });
    return { error: WRONG };
  }
  // Building the file reads a lot of rows, so not too often.
  if (await isRateLimited(`data-download:${user.id}`, 5, 60 * 60)) {
    return { error: "You've downloaded your data several times. Try again in an hour." };
  }
  await logSecurityEvent("data_downloaded", { userId: user.id });
  return { file: JSON.stringify(await exportAccountData(user.id), null, 2) };
}
