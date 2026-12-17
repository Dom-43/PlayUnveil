import "server-only";
import { lt, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/lib/db";
import { aiUsage, rateLimits, securityEvents, sessions } from "@/lib/db/schema";
import { isRateLimited } from "@/lib/rate-limit";

// Deletes data we no longer need: expired login sessions, finished rate-limit counts,
// security events older than 30 days, and AI usage totals older than 90 days.
// This keeps the privacy policy's promises true (and fixes weakness W5).
export async function deleteExpiredRows(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now()`));
  await db.delete(securityEvents).where(lt(securityEvents.createdAt, sql`now() - interval '30 days'`));
  await db.delete(aiUsage).where(lt(aiUsage.day, sql`current_date - 90`));
}

// Runs the clean-up at most once an hour, AFTER the response has been sent, so players never wait for it.
// The rate limiter doubles as the "once an hour" timer: only the first call in each hour gets through.
export function scheduleCleanup(): void {
  after(async () => {
    try {
      if (await isRateLimited("cleanup-hourly", 1, 60 * 60, { logHit: false })) {
        return;
      }
      await deleteExpiredRows();
    } catch (error) {
      console.error("Clean-up failed:", error instanceof Error ? error.message : "unknown error");
    }
  });
}
