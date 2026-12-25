"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { decideCase, dismissReports, type Decision } from "@/lib/community/review";
import { logSecurityEvent } from "@/lib/security-log";

const EVENTS = {
  approve: "community_approved",
  reject: "community_rejected",
  remove: "community_removed",
  restore: "community_restored",
} as const;

export async function reviewCase(formData: FormData): Promise<void> {
  // Checked again here, not just on the page: anyone can send a request straight to an action.
  const admin = await requireAdmin();

  const caseId = String(formData.get("caseId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").replace(/\r\n?/g, "\n").trim();
  if (!(decision in EVENTS)) {
    redirect(`/admin/review/${encodeURIComponent(caseId)}?error=decision`);
  }
  // Sending a case back or taking it down needs a reason the author can act on.
  // Restoring needs no reason: the author gets their case back as it was.
  if (decision !== "approve" && decision !== "restore" && (note.length < 5 || note.length > 500)) {
    redirect(`/admin/review/${encodeURIComponent(caseId)}?error=note`);
  }

  const result = await decideCase(caseId, admin.id, decision as Decision, decision === "approve" || decision === "restore" ? null : note);
  if (result !== "ok") {
    redirect(`/admin/review/${encodeURIComponent(caseId)}?error=${result}`);
  }
  // Every decision is recorded: who, what and when (the case id is ours, never player text).
  await logSecurityEvent(EVENTS[decision as Decision], { userId: admin.id, detail: caseId });
  redirect(`/admin/review?done=${decision}`);
}

// The reports were wrong: keep the case as it is and close its open reports.
export async function dismissCaseReports(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const caseId = String(formData.get("caseId") ?? "");
  const result = await dismissReports(caseId, admin.id);
  if (result === "own-case") {
    redirect(`/admin/review/${encodeURIComponent(caseId)}?error=own-case`);
  }
  if (result === "none") {
    redirect(`/admin/review/${encodeURIComponent(caseId)}?error=no-reports`);
  }
  await logSecurityEvent("community_reports_dismissed", { userId: admin.id, detail: caseId });
  redirect("/admin/review?done=dismiss");
}
