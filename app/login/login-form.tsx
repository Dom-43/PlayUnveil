"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState | null, FormData>(login, null);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="font-semibold">Username</span>
        <input
          name="username"
          required
          maxLength={20}
          autoComplete="username"
          defaultValue={state?.username}
          className="field mt-1.5"
        />
      </label>

      <label className="block">
        <span className="font-semibold">Password</span>
        <input
          name="password"
          type="password"
          required
          maxLength={128}
          autoComplete="current-password"
          className="field mt-1.5"
        />
      </label>

      <button
        type="submit"
        disabled={pending}
        className="btn"
      >
        {pending ? "Logging in…" : "Log in"}
      </button>

      {state?.error && <p className="error">{state.error}</p>}
    </form>
  );
}
