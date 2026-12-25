import { Suspense } from "react";
import { redirect } from "next/navigation";
import { logout } from "@/lib/auth/actions";
import { getCurrentUser, getSuspendedUser } from "@/lib/auth/session";
import { BAN_REASONS } from "@/lib/ban-reasons";
import { DeleteAccountForm } from "../profile/delete-account-form";
import { DownloadDataForm } from "../profile/download-data-form";

export const metadata = { title: "Account suspended · Unveil", robots: { index: false, follow: false } };

// The only page a suspended player can use while logged in.
async function Suspended() {
  const user = await getSuspendedUser();
  if (!user) {
    // Not suspended (any more): nothing to see here.
    redirect((await getCurrentUser()) ? "/" : "/login");
  }

  return (
    <>
      <div className="card mt-6 space-y-2">
        <p>
          <span className="font-semibold">{user.username}</span> was suspended on{" "}
          {user.bannedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.
        </p>
        <p>
          Reason: <span className="font-semibold">{BAN_REASONS[user.banReason]}</span>
        </p>
        <p className="text-sm text-muted">
          You can&apos;t play, and your cases and leaderboard place are hidden. If you think this is a mistake, email{" "}
          <a href="mailto:playunveil@gmail.com" className="underline">
            playunveil@gmail.com
          </a>
          .
        </p>
      </div>

      <h2 className="section-title">Your data</h2>
      <DownloadDataForm />

      <h2 className="section-title">Delete account</h2>
      <DeleteAccountForm />

      <form action={logout} className="mt-8">
        <button type="submit" className="text-sm underline">
          Log out
        </button>
      </form>
    </>
  );
}

export default function SuspendedPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <h1 className="display text-4xl reveal">Account suspended</h1>
      <Suspense fallback={<p className="mt-4 text-muted">Loading…</p>}>
        <Suspended />
      </Suspense>
    </main>
  );
}
