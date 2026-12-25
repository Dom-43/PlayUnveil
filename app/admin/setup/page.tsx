import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAdminForMfa } from "@/lib/auth/admin";
import { MfaSetup } from "./mfa-setup";

export const metadata = {
  title: "Set up two-factor · Unveil",
  robots: { index: false, follow: false },
};

async function SetupGate() {
  const gate = await requireAdminForMfa();
  // Already set up: changing the phone means using a recovery code, or the reset in the release checklist.
  if (gate.status !== "needs-setup") {
    redirect("/admin");
  }
  return <MfaSetup />;
}

export default function SetupPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <h1 className="display text-4xl reveal">Set up two-factor</h1>
      <p className="mt-3 text-muted">
        The admin area needs a code from an authenticator app as well as your
        password. You only do this once.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Loading…</p>}>
        <SetupGate />
      </Suspense>
    </main>
  );
}
