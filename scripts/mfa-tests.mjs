// Offline tests for lib/auth/mfa.ts (no network, no database). Run: npm run test:mfa
import { randomBytes } from "node:crypto";
process.env.MFA_ENCRYPTION_KEY ??= randomBytes(32).toString("hex"); // a throwaway key, only for this test
const mfa = await import("../lib/auth/mfa.ts");

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}
function throws(fn) {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

// 1. The official test values from RFC 6238 (SHA-1), last 6 digits.
const rfcSecret = Buffer.from("12345678901234567890");
for (const [seconds, expected] of [
  [59, "287082"],
  [1111111109, "081804"],
  [1111111111, "050471"],
  [1234567890, "005924"],
  [2000000000, "279037"],
  [20000000000, "353130"],
]) {
  check(`RFC 6238 code at ${seconds}s`, mfa.totpCode(rfcSecret, mfa.currentStep(seconds * 1000)) === expected);
}

// 2. Base32, checked against the RFC 4648 test value.
check("base32 of 'foobar'", mfa.toBase32(Buffer.from("foobar")) === "MZXW6YTBOI");

// 3. Accepting and rejecting codes.
const secret = mfa.newTotpSecret();
const now = Date.now();
const step = mfa.currentStep(now);
check("current code accepted", mfa.checkTotp(secret, mfa.totpCode(secret, step), 0, now) === step);
check("code from 30s ago accepted (clock drift)", mfa.checkTotp(secret, mfa.totpCode(secret, step - 1), 0, now) === step - 1);
check("code from 60s ago rejected", mfa.checkTotp(secret, mfa.totpCode(secret, step - 2), 0, now) === null);
check("code 60s in the future rejected", mfa.checkTotp(secret, mfa.totpCode(secret, step + 2), 0, now) === null);
check("same code a second time rejected (replay)", mfa.checkTotp(secret, mfa.totpCode(secret, step), step, now) === null);
check("older code after a newer one rejected", mfa.checkTotp(secret, mfa.totpCode(secret, step - 1), step, now) === null);
check("wrong code rejected", mfa.checkTotp(secret, mfa.totpCode(secret, step) === "000000" ? "111111" : "000000", 0, now) === null);
check("letters rejected", mfa.checkTotp(secret, "12a456", 0, now) === null);
check("7 digits rejected", mfa.checkTotp(secret, "1234567", 0, now) === null);
check("another secret's code rejected", mfa.checkTotp(mfa.newTotpSecret(), mfa.totpCode(secret, step), 0, now) === null);

// 4. Encrypting the secret.
const userA = "11111111-1111-1111-1111-111111111111";
const userB = "22222222-2222-2222-2222-222222222222";
const stored = mfa.encryptSecret(secret, userA);
check("decrypts back to the same secret", mfa.decryptSecret(stored, userA).equals(secret));
check("stored value doesn't contain the secret", !stored.includes(secret.toString("base64url")) && !stored.includes(mfa.toBase32(secret)));
check("same secret encrypts differently each time (fresh IV)", mfa.encryptSecret(secret, userA) !== stored);
check("another user's row can't decrypt it", throws(() => mfa.decryptSecret(stored, userB)));
const parts = stored.split(".");
const flipped = Buffer.from(parts[3], "base64url");
flipped[0] ^= 1;
check("tampered value rejected", throws(() => mfa.decryptSecret([parts[0], parts[1], parts[2], flipped.toString("base64url")].join("."), userA)));
check("unknown format rejected", throws(() => mfa.decryptSecret("garbage", userA)));
const realKey = process.env.MFA_ENCRYPTION_KEY;
process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString("hex");
check("wrong encryption key rejected", throws(() => mfa.decryptSecret(stored, userA)));
process.env.MFA_ENCRYPTION_KEY = "too-short";
check("bad key setting refused", throws(() => mfa.encryptSecret(secret, userA)));
process.env.MFA_ENCRYPTION_KEY = realKey;

// 5. Recovery codes.
const codes = mfa.newRecoveryCodes();
check("8 recovery codes", codes.length === 8);
check("recovery codes look like XXXXX-XXXXX", codes.every((c) => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(c)));
check("recovery codes are all different", new Set(codes).size === 8);
check(
  "recovery code accepted lower case, no dash",
  mfa.hashRecoveryCode(codes[0].toLowerCase().replace("-", " ")) === mfa.hashRecoveryCode(codes[0]),
);
check("different recovery codes hash differently", mfa.hashRecoveryCode(codes[0]) !== mfa.hashRecoveryCode(codes[1]));

// 6. The setup link.
const uri = mfa.otpauthUri("ABC", "testadmin");
check("setup link format", uri === "otpauth://totp/Unveil%3Atestadmin?secret=ABC&issuer=Unveil&algorithm=SHA1&digits=6&period=30");

console.log(`\n${passed} of ${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
