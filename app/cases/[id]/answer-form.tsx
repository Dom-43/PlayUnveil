"use client";

import { useActionState } from "react";
import type { Location, Suspect } from "@/lib/case-types";
import { submitAnswer, type JudgeResult } from "./actions";
import { SupportNotice } from "@/app/support-notice";

type Props = {
  caseId: string;
  suspects: Suspect[];
  locations: Location[];
  whereQuestion: string;
};

export function AnswerForm({ caseId, suspects, locations, whereQuestion }: Props) {
  const [result, formAction, pending] = useActionState<JudgeResult | null, FormData>(submitAnswer, null);

  return (
    <form action={formAction} className="card mt-4 space-y-5">
      <input type="hidden" name="caseId" value={caseId} />

      <label className="block">
        <span className="font-semibold">Who did it?</span>
        <select name="who" required defaultValue="" className="field mt-1.5">
          <option value="" disabled>Choose a suspect</option>
          {suspects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="font-semibold">{whereQuestion}</span>
        <select name="where" required defaultValue="" className="field mt-1.5">
          <option value="" disabled>Choose one</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="font-semibold">Why did they do it?</span>
        <textarea name="why" required minLength={5} maxLength={500} rows={3} className="field mt-1.5" />
        <span className="mt-1.5 block text-xs text-muted">
          Your motive is marked by an AI judge (Claude, by Anthropic). It can make mistakes.
        </span>
      </label>
      {result?.support && <SupportNotice />}
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Checking…" : "Submit theory"}
      </button>

      {result?.error && <p className="error">{result.error}</p>}
      {result?.total !== undefined && (
        <div className="rounded-lg border border-accent/40 bg-accent/10 p-4">
          <p className="font-semibold">{result.feedback}</p>
          <p className="text-sm">
  Who: {result.who} · Why: {result.why} · Where: {result.where} · Hints: −{result.hintPenalty} · Total: {result.total}
</p>
        </div>
      )}
    </form>
  );
}

