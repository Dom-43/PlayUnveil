import "server-only";
import { cookies } from "next/headers";

// Hints a GUEST has revealed, kept in a cookie in their own browser. Nothing is stored on our server.
// A guest could edit the cookie to lower their own penalty, but guest scores are never saved
// and practice cases aren't ranked, so it changes nothing for anyone else.
const COOKIE = "guest_hints";

function readEntries(value: string | undefined): string[] {
  return (value ?? "").split(",").filter(Boolean);
}

export async function getGuestHintIds(caseId: string): Promise<string[]> {
  const prefix = `${caseId}:`;
  return readEntries((await cookies()).get(COOKIE)?.value)
    .filter((entry) => entry.startsWith(prefix))
    .map((entry) => entry.slice(prefix.length));
}

export async function addGuestHint(caseId: string, hintId: string): Promise<void> {
  const store = await cookies();
  const entries = new Set(readEntries(store.get(COOKIE)?.value));
  entries.add(`${caseId}:${hintId}`);
  store.set(COOKIE, [...entries].join(","), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24, // forgotten after a day
    path: "/",
  });
}
