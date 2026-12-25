"use client";

import { useActionState } from "react";
import { reportCommunityCase, type ReportResult } from "./actions";

const REASONS = [
  ["real_person", "It's about a real person"],
  ["hateful", "Hateful or harassing"],
  ["sexual", "Sexual content"],
  ["personal_details", "Personal details (addresses, phone numbers…)"],
  ["spam", "Spam or advertising"],
  ["broken", "Broken or impossible to solve"],
  ["judge_trick", "Tries to trick the AI judge"],
  ["other", "Something else"],
] as const;

export function ReportForm({ caseId }: { caseId: string }) {
  const [result, formAction, pending] = useActionState<ReportResult | null, FormData>(reportCommunityCase, null);

  if (result?.done) {
    return <p className="mt-10 text-sm text-muted">Thanks for reporting. We&apos;ll look at this case. The author won&apos;t see who reported it.</p>;
  }
  return (
    <details className="mt-10 text-sm">
      <summary className="cursor-pointer text-muted">Report this case</summary>
      <form action={formAction} className="card mt-3 space-y-4">
        <input type="hidden" name="caseId" value={caseId} />
        <label className="block">
          <span className="font-semibold">What&apos;s wrong?</span>
          <select name="reason" required defaultValue="" className="field mt-1.5">
            <option value="" disabled>
              Choose a reason
            </option>
            {REASONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="font-semibold">Anything else? (optional)</span>
          <textarea name="note" maxLength={300} rows={2} className="field mt-1.5" />
          <span className="mt-1 block text-xs text-muted">Only our admins see reports. The author never sees who reported.</span>
        </label>
        {result?.error && <p className="error">{result.error}</p>}
        <button type="submit" disabled={pending} className="btn-ghost">
          {pending ? "Sending…" : "Send report"}
        </button>
      </form>
    </details>
  );
}
