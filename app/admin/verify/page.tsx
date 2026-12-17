import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAdminForMfa } from "@/lib/auth/admin";
import { VerifyForm } from "./verify-form";

export const metadata = {
  title: "Two-factor check · Unveil",
  robots: { index: false, follow: false },
};

async function VerifyGate() {
  const gate = await requireAdminForMfa();
  if (gate.status === "needs-setup") {
    redirect("/admin/setup");
  }
  if (gate.status === "ok") {
    redirect("/admin");
  }
  return <VerifyForm />;
}

export default function VerifyPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16">
      <h1 className="display text-4xl reveal">Two-factor check</h1>
      <p className="mt-3 text-muted">
        Enter the 6-digit code from your authenticator app. You&apos;ll be asked
        again after 12 hours.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Loading…</p>}>
        <VerifyGate />
      </Suspense>
    </main>
  );
}
