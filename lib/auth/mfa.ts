import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

// ---------- Encrypting the secret (AES-256-GCM) ----------
// The key lives only in the environment (never in the database or the code), so a stolen copy of
// the database doesn't reveal anyone's two-factor secret.

function getKey(): Buffer {
  const hex = process.env.MFA_ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error(
      "MFA_ENCRYPTION_KEY must be 64 hex characters. Generate one with: openssl rand -hex 32",
    );
  }
  return Buffer.from(hex, "hex");
}

// GCM also detects tampering. The user's id is bound in as "additional data", so an encrypted
// secret copied onto another admin's row won't decrypt.
export function encryptSecret(secret: Buffer, userId: string): string {
  const iv = randomBytes(12); // a fresh random IV every time, never reused
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), encrypted]
    .map((part) =>
      typeof part === "string" ? part : part.toString("base64url"),
    )
    .join(".");
}

// Throws if the value was changed, or belongs to a different user.
export function decryptSecret(stored: string, userId: string): Buffer {
  const [version, iv, tag, encrypted] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !encrypted) {
    throw new Error("Unknown two-factor secret format.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64url")),
    decipher.final(),
  ]);
}

// ---------- Time-based codes (TOTP, RFC 6238), as used by authenticator apps ----------

const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

// Authenticator apps want the secret written in base32.
export function toBase32(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32[(value << (5 - bits)) & 31];
  }
  return out;
}

// 20 random bytes (160 bits), the size RFC 4226 recommends.
export function newTotpSecret(): Buffer {
  return randomBytes(20);
}

export function currentStep(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000 / STEP_SECONDS);
}

// The 6-digit code for one 30-second step.
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const number = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return number.toString().padStart(DIGITS, "0");
}

// Returns the step the code belongs to, or null. Allows 30 seconds either side for a phone clock
// that is slightly off, but never a step at or before lastUsedStep, so each code works only once.
export function checkTotp(
  secret: Buffer,
  code: string,
  lastUsedStep: number,
  nowMs = Date.now(),
): number | null {
  if (!/^\d{6}$/.test(code)) {
    return null;
  }
  const now = currentStep(nowMs);
  let match: number | null = null;
  // Check all three every time (no early exit), so the timing doesn't hint which one matched.
  for (const step of [now - 1, now, now + 1]) {
    const same = timingSafeEqual(
      Buffer.from(totpCode(secret, step)),
      Buffer.from(code),
    );
    if (same && step > lastUsedStep) {
      match = step;
    }
  }
  return match;
}

// The link an authenticator app understands (most can also take the base32 key typed in).
export function otpauthUri(secretBase32: string, username: string): string {
  const label = encodeURIComponent(`Unveil:${username}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=Unveil&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// ---------- Recovery codes, for a lost phone ----------

// 8 codes like "K7QPX-M2RTA": 50 random bits each, far too many to guess within the rate limit.
export function newRecoveryCodes(): string[] {
  return Array.from({ length: 8 }, () => {
    const code = toBase32(randomBytes(7)).slice(0, 10);
    return `${code.slice(0, 5)}-${code.slice(5)}`;
  });
}

// Accepts the code with or without the dash, spaces or lower case.
export function normaliseRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

// The codes are long and random, so a plain SHA-256 is enough (unlike passwords, which need Argon2).
export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(normaliseRecoveryCode(code)).digest("hex");
}
