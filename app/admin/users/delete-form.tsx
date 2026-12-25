"use client";

import { useActionState } from "react";
import { DELETE_REASONS } from "@/lib/ban-reasons";
import { deletePlayer, type DeleteState } from "./actions";
import { BAN_REASONS } from "./labels";

export function DeleteForm({ userId, username }: { userId: string; username: string }) {
  const [state, formAction, pending] = useActionState<DeleteState | null, FormData>(deletePlayer, null);

  return (
    <form action={formAction} className="card mt-4 space-y-4 border-accent/40">
      <input type="hidden" name="userId" value={userId} />
      <p className="text-sm text-muted">
        Deletes the account, scores, hints, interrogations and cases for good. It can&apos;t be undone, and they lose the chance to
        download their data. For most problems, the suspension is enough.
      </p>
      <label className="block">
        <span className="font-semibold">Reason</span>
        <select name="reason" required defaultValue="" className="field mt-1.5">
          <option value="" disabled>
            Choose a reason
          </option>
          {DELETE_REASONS.map((value) => (
            <option key={value} value={value}>
              {BAN_REASONS[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="font-semibold">
          Type <span className="font-mono">{username}</span> to confirm
        </span>
        {/* The browser catches typing mistakes before a code is used up. The server checks again. */}
        <input name="username" required pattern={username} title={username} autoComplete="off" maxLength={20} className="field mt-1.5" />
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
      <button
        type="submit"
        disabled={pending}
        className="inline-block rounded-full bg-accent px-6 py-2.5 font-medium text-paper transition hover:bg-red-600 disabled:opacity-40"
      >
        {pending ? "Deleting…" : "Delete account for good"}
      </button>
      {state?.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
