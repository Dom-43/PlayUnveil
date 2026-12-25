import "server-only";
import { sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/lib/db";
import { aiUsage } from "@/lib/db/schema";

export type AiFeature = "judge" | "suspect" | "community";

// What the AI files report after each call. (They can't save it themselves: the test scripts run them
// outside Next.js, so they take this as a callback instead.)
export type AiUsageReport = { model: string; inputTokens: number; outputTokens: number };

// Returns a callback that adds one call's tokens to today's totals.
// Saved after the response is sent, and one statement adds to the totals, so busy moments can't lose counts.
export function usageRecorder(feature: AiFeature) {
  return (report: AiUsageReport) => {
    after(async () => {
      try {
        await db
          .insert(aiUsage)
          .values({
            day: sql`current_date`,
            feature,
            model: report.model.slice(0, 60),
            calls: 1,
            inputTokens: report.inputTokens,
            outputTokens: report.outputTokens,
          })
          .onConflictDoUpdate({
            target: [aiUsage.day, aiUsage.feature, aiUsage.model],
            set: {
              calls: sql`${aiUsage.calls} + 1`,
              inputTokens: sql`${aiUsage.inputTokens} + ${report.inputTokens}`,
              outputTokens: sql`${aiUsage.outputTokens} + ${report.outputTokens}`,
            },
          });
      } catch {
        console.error(`AI usage for "${feature}" could not be saved.`);
      }
    });
  };
}
