"use client";

import { useActionState } from "react";
import { verifyMfa, type VerifyState } from "../mfa-actions";

export function VerifyForm() {
  const [state, formAction, pending] = useActionState<
    VerifyState | null,
    FormData
  >(verifyMfa, null);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="font-semibold">Code</span>
        <input
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          maxLength={40}
          className="field mt-1.5 font-mono tracking-widest"
        />
      </label>
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Checking…" : "Continue"}
      </button>
      {state?.error && <p className="error">{state.error}</p>}
      <p className="text-xs text-muted">
        Lost your phone? Type one of your recovery codes instead.
      </p>
    </form>
  );
}
