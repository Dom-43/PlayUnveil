"use client";

import { useState, useTransition } from "react";
import type { Suspect } from "@/lib/case-types";
import type { InterrogationLine } from "@/lib/progress";
import { askSuspect } from "./actions";
import { SupportNotice } from "@/app/support-notice";

type Props = {
  caseId: string;
  suspects: Suspect[]; // only the suspects who can be questioned
  initialLines: InterrogationLine[];
  initialQuestionsLeft: number | null; // null for guests: their limit is counted on the server
  guest: boolean;
};

export function InterrogationPanel({ caseId, suspects, initialLines, initialQuestionsLeft, guest }: Props) {
  const [suspectId, setSuspectId] = useState(suspects[0]?.id ?? "");
  const [lines, setLines] = useState(initialLines);
  const [questionsLeft, setQuestionsLeft] = useState(initialQuestionsLeft);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [support, setSupport] = useState(false);
  const [pending, startTransition] = useTransition();

  const suspect = suspects.find((s) => s.id === suspectId);
  const conversation = lines.filter((line) => line.suspectId === suspectId);

  function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    startTransition(async () => {
      const result = await askSuspect(caseId, suspectId, text);
      setSupport(result.support === true);
      if (result.support) {
        setError(null);
        setQuestion("");
        return;
      }
      if (result.questionsLeft !== undefined) setQuestionsLeft(result.questionsLeft);
      if (result.error || !result.answer) {
        setError(result.error ?? "Something went wrong.");
        return;
      }
      setError(null);
      setQuestion("");
      setLines((previous) => [
        ...previous,
        { suspectId, role: "player", content: text },
        { suspectId, role: "suspect", content: result.answer! },
      ]);
    });
  }

  return (
    <div className="card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={suspectId}
          onChange={(e) => setSuspectId(e.target.value)}
          className="field w-auto"
        >
          {suspects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted">
          {guest
            ? "Guests: 3 questions a day, and suspects don't remember earlier questions."
            : `Questions left in this case: ${questionsLeft}`}
        </p>
      </div>

      <div className="mt-4 space-y-3">
        {conversation.length === 0 && (
                    <p className="text-sm text-muted">
                    Ask {suspect?.name} anything about the case. Suspects are played by an AI (Claude, by Anthropic), and
                    everything they say is fiction.
                  </p>
        )}
        {conversation.map((line, i) => (
          <p key={i} className={line.role === "player" ? "text-right" : ""}>
            <span className="block eyebrow">
              {line.role === "player" ? "You" : suspect?.name}
            </span>
            {line.content}
          </p>
        ))}
      </div>

      <form onSubmit={ask} className="mt-4 flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          disabled={pending || questionsLeft === 0}
          placeholder={questionsLeft === 0 ? "No questions left" : "Your question…"}
          className="field flex-1"
        />
        <button
          type="submit"
          disabled={pending || questionsLeft === 0}
          className="btn"
        >
          {pending ? "…" : "Ask"}
        </button>
      </form>
      {support && <SupportNotice />}
      {error && <p className="error mt-2">{error}</p>}
    </div>
  );
}
