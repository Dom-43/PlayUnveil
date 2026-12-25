import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";
import { logSecurityEvent } from "@/lib/security-log";


// Moved to its own file; re-exported so existing imports keep working.
export { getClientIpHash } from "@/lib/client-ip";

// Counts one attempt for `key` and says whether it went over `limit` in the current window.
// The counts live in the database, so they are shared by every server instance and survive restarts.
// The database does the counting in ONE statement, so two requests at the same moment can't both slip through.
// The first blocked attempt in each window is written to the security log (once, so an attacker
// can't flood the log). Pass logHit: false for internal timers such as the hourly clean-up.
export async function isRateLimited(
  key: string,
  limit: number,
  windowSeconds: number,
  { logHit = true }: { logHit?: boolean } = {},
): Promise<boolean> {
  const newWindowEnd = sql`now() + make_interval(secs => ${windowSeconds})`;
  const windowOver = sql`${rateLimits.resetAt} <= now()`;

  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: newWindowEnd })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        // Window over: start again at 1. Otherwise: add 1.
        count: sql`case when ${windowOver} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${windowOver} then ${newWindowEnd} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count });

  if (logHit && row.count === limit + 1) {
    // Only the part before ":" (e.g. "login-ip"), never the IP hash or username inside the key.
    await logSecurityEvent("rate_limited", { detail: key.split(":")[0] });
  }
  return row.count > limit;
}

// Gives back ONE attempt, for limits that should only count failures. Call it after a success.
export async function refundAttempt(key: string): Promise<void> {
  await db
    .update(rateLimits)
    .set({ count: sql`${rateLimits.count} - 1` })
    .where(and(eq(rateLimits.key, key), gt(rateLimits.count, 0)));
}
