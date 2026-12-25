"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { checkAdminCode } from "@/lib/auth/admin-code";
import { banUser, deleteUserAsAdmin, isBanReason, isDeleteReason, unbanUser } from "@/lib/admin/users";
import { logSecurityEvent } from "@/lib/security-log";

export type SuspendState = { error?: string };

export async function suspendPlayer(_previous: SuspendState | null, formData: FormData): Promise<SuspendState> {
  // Checked again here, not just on the page: anyone can send a request straight to an action.
  const admin = await requireAdmin();
  const targetId = String(formData.get("userId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  if (!isBanReason(reason)) {
    return { error: "Choose a reason." };
  }

  // A fresh code every time: a stolen admin session alone can't suspend anyone.
  const code = await checkAdminCode(admin.id, String(formData.get("code") ?? ""), "action");
  if (code === "too-many") {
    return { error: "Too many wrong codes. Wait 15 minutes and try again." };
  }
  if (code === "wrong") {
    return { error: "That code didn't work. Each code works once, so wait for the next one in your app." };
  }

  if ((await banUser(targetId, admin.id, reason)) !== "ok") {
    return { error: "This account can't be suspended. It may be an admin, already suspended or deleted." };
  }
  // The full record (who and why) is in admin_actions. No player id here, so this log can't outlive a deleted account.
  await logSecurityEvent("user_banned", { userId: admin.id, detail: reason });
  redirect(`/admin/users/${targetId}?done=suspended`);
}

// No code needed: lifting a suspension gives access back and harms nobody.
export async function liftSuspension(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const targetId = String(formData.get("userId") ?? "");
  if ((await unbanUser(targetId, admin.id)) !== "ok") {
    redirect("/admin/users?error=not-suspended");
  }
  await logSecurityEvent("user_unbanned", { userId: admin.id });
  redirect(`/admin/users/${targetId}?done=lifted`);
}

export type DeleteState = { error?: string };

export async function deletePlayer(_previous: DeleteState | null, formData: FormData): Promise<DeleteState> {
  const admin = await requireAdmin();
  const targetId = String(formData.get("userId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const typedUsername = String(formData.get("username") ?? "").trim();
  if (!isDeleteReason(reason)) {
    return { error: "Choose a reason." };
  }

  const code = await checkAdminCode(admin.id, String(formData.get("code") ?? ""), "action");
  if (code === "too-many") {
    return { error: "Too many wrong codes. Wait 15 minutes and try again." };
  }
  if (code === "wrong") {
    return { error: "That code didn't work. Each code works once, so wait for the next one in your app." };
  }

  if ((await deleteUserAsAdmin(targetId, admin.id, typedUsername, reason)) !== "ok") {
    return { error: "Nothing was deleted. Check the username, and that the account is still suspended." };
  }
  await logSecurityEvent("user_deleted", { userId: admin.id, detail: reason });
  redirect("/admin/users?done=deleted");
}
