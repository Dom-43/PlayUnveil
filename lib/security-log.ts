import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { securityEvents, type SecurityEventType } from "@/lib/db/schema";
import { getClientIpHash } from "@/lib/client-ip";

type EventOptions = {
  userId?: string;
  detail?: string; // a short fixed label from our own code. NEVER pass anything a player typed.
  withIp?: boolean; // false for sensitive events, so they can't be linked to a person
};

// Records a security event for the admin dashboard.
// The write happens AFTER the response is sent, so it adds no delay (and no timing clues),
// and if the log can't be written, the player's request still works.
export async function logSecurityEvent(type: SecurityEventType, options: EventOptions = {}): Promise<void> {
  const { userId, detail, withIp = true } = options;
  const ipHash = withIp ? await getClientIpHash() : null;

  after(async () => {
    try {
      await db.insert(securityEvents).values({
        type,
        userId: userId ?? null,
        ipHash,
        detail: detail ? detail.slice(0, 50) : null,
      });
    } catch {
      // Only the event type: the database error would include the user id and IP hash.
      console.error(`Security event "${type}" could not be saved.`);
    }
  });
}
