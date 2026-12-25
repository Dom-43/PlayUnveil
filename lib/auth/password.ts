import "server-only";
import { hash, verify } from "@node-rs/argon2";

// Argon2id settings, matching the OWASP Password Storage Cheat Sheet minimum.
const options = {
  memoryCost: 19456, // 19 MiB of memory per hash: makes GPU cracking expensive
  timeCost: 2, // 2 passes over that memory
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}
