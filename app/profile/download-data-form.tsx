"use client";

import { useActionState } from "react";
import { downloadMyData, type DownloadState } from "./actions";

// Saves the text as a file. It never leaves the browser again, and isn't kept on the page.
function saveFile(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "unveil-my-data.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type State = { error?: string; saved?: boolean };

export function DownloadDataForm() {
  const [state, formAction, pending] = useActionState<State | null, FormData>(async (_previous, formData) => {
    const result: DownloadState = await downloadMyData(null, formData);
    if (result.file) {
      saveFile(result.file);
      return { saved: true };
    }
    return { error: result.error };
  }, null);

  return (
    <form action={formAction} className="card space-y-4">
      <p className="leading-7 text-paper/80">
        A file with everything we store about you: your answers, scores, hints, questions to suspects, cases and reports. It&apos;s
        private, so don&apos;t do this on a shared computer.
      </p>
      <label className="block">
        <span className="font-semibold">Your password</span>
        <input name="password" type="password" required maxLength={128} autoComplete="current-password" className="field mt-1.5" />
      </label>
      <button type="submit" disabled={pending} className="btn">
        {pending ? "Preparing…" : "Download my data"}
      </button>
      {state?.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state?.saved && (
        <p className="text-sm text-muted" role="status">
          Saved as unveil-my-data.json in your downloads.
        </p>
      )}
    </form>
  );
}
