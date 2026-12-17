import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";

// A keyed hash (HMAC) of the visitor's IP address, so the real address is never stored.
// A plain hash isn't enough: there are only about 4 billion IPv4 addresses, so anyone with the
// database could hash them all and look the answer up. Without the secret key, they can't.
//
// Vercel sets x-forwarded-for itself and drops any value the visitor sent, so it can be trusted there.
// Without a proxy like that, a visitor could fake it.
export async function getClientIpHash(): Promise<string> {
  const secret = process.env.IP_HASH_SECRET;
  if (!secret) {
    throw new Error("IP_HASH_SECRET is not set. Add it to .env (see .env.example).");
  }
  const forwardedFor = (await headers()).get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0].trim() || "unknown";
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}
