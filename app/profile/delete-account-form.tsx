"use client";

import { useActionState } from "react";
import { deleteAccount, type DeleteAccountState } from "./actions";

export function DeleteAccountForm() {
  const [state, formAction, pending] = useActionState<DeleteAccountState | null, FormData>(deleteAccount, null);

  return (
    <form action={formAction} className="card space-y-4 border-accent/40">
      <p className="leading-7 text-paper/80">
        This permanently deletes your account, scores, hints and interrogations. It can&apos;t be undone.
      </p>
      <label className="block">
        <span className="font-semibold">Your password</span>
        <input
          name="password"
          type="password"
          required
          maxLength={128}
          autoComplete="current-password"
          className="field mt-1.5"
        />
      </label>
      <label className="flex items-start gap-3 text-sm text-paper/80">
        <input type="checkbox" name="understand" required className="mt-1 size-4 accent-accent" />
        <span>I understand my account and progress will be deleted for good.</span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-block rounded-full bg-accent px-6 py-2.5 font-medium text-paper transition hover:bg-red-600 disabled:opacity-40"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </button>
      {state?.error && <p className="error">{state.error}</p>}
    </form>
  );
}
