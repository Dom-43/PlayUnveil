"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createOwnCase, deleteOwnCase, saveOwnCase, submitOwnCase, withdrawOwnCase } from "@/lib/community/access";
import { completenessProblems, parseCaseDraft, type CaseDraft } from "@/lib/community/validate";
import { isRateLimited } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

export type SaveResult = { error?: string; saved?: boolean; problems?: string[] };

const NOT_FOUND = "That case doesn't exist, or it can't be edited right now.";

// What a brand-new case starts as.
const EMPTY: CaseDraft = {
  title: "Untitled case",
  setting: "",
  summary: "",
  briefing: "",
  difficulty: "medium",
  whereQuestion: "",
  suspects: [],
  evidence: [],
  locations: [],
  solution: { culprit: null, location: null, motive: "", explanation: "", whyGuide: "" },
};

export async function createCase(): Promise<void> {
  // The author always comes from the session, never from the browser.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (await isRateLimited(`community-create:${user.id}`, 10, 60 * 60)) {
    redirect("/create?error=too-many");
  }
  const parsed = parseCaseDraft(EMPTY);
  if (!parsed.ok) {
    throw new Error("The empty case template is invalid.");
  }
  const id = await createOwnCase(user.id, parsed.content, parsed.secret);
  if (!id) {
    redirect("/create?error=limit");
  }
  redirect(`/create/${id}`);
}

// The draft is whatever the browser sent: it is checked completely before anything is saved.
export async function saveCase(caseId: string, draft: unknown): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Your session has ended. Log in again to keep editing." };
  }
  if (await isRateLimited(`community-save:${user.id}`, 30, 60 * 60)) {
    return { error: "Too many saves in an hour. Wait a little and try again." };
  }
  const parsed = parseCaseDraft(draft);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  if (!(await saveOwnCase(String(caseId), user.id, parsed.content, parsed.secret))) {
    return { error: NOT_FOUND };
  }
  return { saved: true, problems: completenessProblems(parsed.content, parsed.secret) };
}

export async function deleteCase(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  await deleteOwnCase(String(formData.get("caseId") ?? ""), user.id);
  // Same result whether it existed or not.
  redirect("/create");
}

// Sends a finished case for review. Completeness is checked again on the server from what is saved.
export async function submitCase(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const caseId = String(formData.get("caseId") ?? "");
  if (await isRateLimited(`community-submit:${user.id}`, 10, 60 * 60)) {
    redirect(`/create/${encodeURIComponent(caseId)}?error=too-many`);
  }
  const result = await submitOwnCase(caseId, user.id);
  if (result === "not-found") {
    redirect("/create");
  }
  if (result !== "ok") {
    redirect(`/create/${encodeURIComponent(caseId)}?error=${result}`);
  }
  await logSecurityEvent("community_submitted", { userId: user.id, detail: caseId });
  redirect(`/create/${encodeURIComponent(caseId)}?sent=1`);
}

// Takes a pending or published case back to a draft, so it can be changed.
export async function withdrawCase(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const caseId = String(formData.get("caseId") ?? "");
  await withdrawOwnCase(caseId, user.id);
  redirect(`/create/${encodeURIComponent(caseId)}`);
}
