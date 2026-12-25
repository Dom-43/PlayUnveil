"use client";

import { useActionState } from "react";
import { suspendPlayer, type SuspendState } from "./actions";
import { BAN_REASONS } from "./labels";

export function SuspendForm({ userId, username }: { userId: string; username: string }) {
  const [state, formAction, pending] = useActionState<SuspendState | null, FormData>(suspendPlayer, null);

  return (
    <form action={formAction} className="card mt-4 space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <p className="text-sm text-muted">
        <span className="font-semibold text-paper">{username}</span> will be logged out everywhere. Their cases and leaderboard place are
        hidden, not deleted, and come back if you lift the suspension.
      </p>
      <label className="block">
        <span className="font-semibold">Reason</span>
        <select name="reason" required defaultValue="" className="field mt-1.5">
          <option value="" disabled>
            Choose a reason
          </option>
          {Object.entries(BAN_REASONS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-semibold">Code from your authenticator app</span>
        <input
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          className="field mt-1.5 font-mono tracking-widest"
        />
      </label>
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Suspending…" : "Suspend account"}
      </button>
      {state?.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
