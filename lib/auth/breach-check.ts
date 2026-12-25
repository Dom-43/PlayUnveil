import "server-only";
import { createHash } from "node:crypto";

// Have I Been Pwned's free "range" API. Only the first 5 characters of the password's SHA-1 hash
// are sent (k-anonymity): the service replies with every leaked hash starting with them, and the
// match is checked here. The password, and even its full hash, never leave the server.
const RANGE_URL = "https://api.pwnedpasswords.com/range/";

// true: found in a breach. false: not found. null: the check couldn't run (timeout, outage).
export async function isPasswordBreached(password: string): Promise<boolean | null> {
  const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  try {
    const response = await fetch(RANGE_URL + prefix, {
      // Padding adds fake entries so the reply's size doesn't hint at which prefix was asked for.
      headers: { "Add-Padding": "true", "User-Agent": "Unveil-password-check" },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!response.ok) {
      console.error(`Breach check failed: status ${response.status}`);
      return null;
    }
    // Each line is "SUFFIX:COUNT". Padding lines have a count of 0, so they never match.
    for (const line of (await response.text()).split("\n")) {
      const [lineSuffix, count] = line.trim().split(":");
      if (lineSuffix === suffix && Number(count) > 0) {
        return true;
      }
    }
    return false;
  } catch (error) {
    // Never log the password or its hash.
    console.error("Breach check failed:", error instanceof Error ? error.name : "unknown error");
    return null;
  }
}

