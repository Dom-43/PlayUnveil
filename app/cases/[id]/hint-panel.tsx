"use client";

import { useState, useTransition } from "react";
import type { HintInfo } from "@/lib/case-types";
import { buyHint } from "./actions";

type Props = {
  caseId: string;
  hints: HintInfo[];
  initialRevealed: Record<string, string>;
};


export function HintPanel({ caseId, hints, initialRevealed }: Props) {
  const [revealed, setRevealed] = useState<Record<string, string>>(initialRevealed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reveal(hint: HintInfo) {
    if (!window.confirm(`This hint costs ${hint.cost} points. Reveal it?`)) {
      return;
    }
    startTransition(async () => {
      const result = await buyHint(caseId, hint.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setRevealed((previous) => ({ ...previous, [hint.id]: result.text ?? "" }));
    });
  }

  return (
    <div className="mt-4 space-y-3">
      {hints.map((hint) => (
        <div key={hint.id} className="card">
          <p className="eyebrow">Hint: {hint.part}</p>
          {revealed[hint.id] ? (
            <p className="mt-2">{revealed[hint.id]}</p>
          ) : (
            <button
              type="button"
              onClick={() => reveal(hint)}
              disabled={pending}
              className="btn-ghost mt-3"
            >
              Reveal (−{hint.cost} points)
            </button>
          )}
        </div>
      ))}
      {error && <p className="error">{error}</p>}
    </div>
  );
}