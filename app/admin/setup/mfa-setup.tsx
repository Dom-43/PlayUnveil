"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  beginMfaSetup,
  confirmMfaSetup,
  type ConfirmSetupState,
  type SetupKeyState,
} from "../mfa-actions";

export function MfaSetup() {
  const [key, setKey] = useState<SetupKeyState | null>(null);
  const [starting, startTransition] = useTransition();
  const [state, formAction, pending] = useActionState<
    ConfirmSetupState | null,
    FormData
  >(confirmMfaSetup, null);

  // Done: show the recovery codes once.
  if (state?.recoveryCodes) {
    return (
      <div className="mt-8 card">
        <p className="font-semibold">Two-factor is on.</p>
        <p className="mt-2 text-sm text-muted">
          Save these recovery codes in your password manager now. Each one works
          once if you lose your phone. They will not be shown again.
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm">
          {state.recoveryCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Link href="/admin" className="btn mt-6" prefetch={false}>
          I&apos;ve saved them: go to the dashboard
        </Link>
      </div>
    );
  }

  if (!key?.secret) {
    return (
      <div className="mt-8">
        <button
          type="button"
          className="btn"
          disabled={starting}
          onClick={() =>
            startTransition(async () => setKey(await beginMfaSetup()))
          }
        >
          {starting ? "Preparing…" : "Show my setup key"}
        </button>
        {key?.error && <p className="error mt-3">{key.error}</p>}
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="card">
        <p className="eyebrow">1. Add Unveil to your authenticator app</p>
        <p className="mt-3 text-sm text-muted">
          In the app, choose to enter a setup key, account name{" "}
          <span className="text-paper">Unveil</span>, time-based, and type this
          key:
        </p>
        <p className="mt-3 break-all font-mono text-lg tracking-wider">
          {key.secret.match(/.{1,4}/g)?.join(" ")}
        </p>
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer">
            Setup link (for apps that accept one)
          </summary>
          <p className="mt-2 break-all font-mono">{key.uri}</p>
        </details>
        <p className="mt-3 text-xs text-muted">
          Don&apos;t screenshot this key. Anyone with it can make your codes.
        </p>
      </div>

      <form action={formAction} className="card space-y-4">
        <p className="eyebrow">2. Confirm</p>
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
        <label className="block">
          <span className="font-semibold">6-digit code from the app</span>
          <input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            className="field mt-1.5 font-mono tracking-widest"
          />
        </label>
        <button type="submit" disabled={pending} className="btn">
          {pending ? "Checking…" : "Turn on two-factor"}
        </button>
        {state?.error && <p className="error">{state.error}</p>}
      </form>
    </div>
  );
}
