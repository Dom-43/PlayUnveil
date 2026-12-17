"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signup, type SignupState } from "./actions";

export function SignupForm() {
  const [state, formAction, pending] = useActionState<SignupState | null, FormData>(signup, null);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="font-semibold">Username</span>
        <input
          name="username"
          required
          minLength={3}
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
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          className="field mt-1.5"
        />
        <span className="mt-1 block text-sm text-muted">At least 12 characters.</span>
      </label>
      <label className="flex items-start gap-3 text-sm text-paper/80">
        <input type="checkbox" name="agree" required className="mt-1 size-4 accent-accent" />
        <span>
          I&apos;m 16 or older and I agree to the{" "}
          <Link href="/terms" className="underline">
            Terms of use
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" className="underline">
            Privacy policy
          </Link>
          .
        </span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="btn"
      >
        {pending ? "Creating account…" : "Create account"}
      </button>

      {state?.error && <p className="error">{state.error}</p>}
    </form>
  );
}
