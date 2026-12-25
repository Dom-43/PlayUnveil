// Tests for lib/auth/breach-check.ts. Run: npm run test:breach
// Offline by default (a fake API stands in for Have I Been Pwned).
// Add --live to also ask the real service about two test passwords (only 5 hash characters are sent).
import { createHash, randomBytes } from "node:crypto";
const { isPasswordBreached } = await import("../lib/auth/breach-check.ts");

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}
const sha1 = (text) => createHash("sha1").update(text, "utf8").digest("hex").toUpperCase();

// Fake API: records what was asked, replies with whatever the test sets.
const realFetch = globalThis.fetch;
let lastUrl = "";
let lastHeaders = {};
let reply = () => new Response("", { status: 200 });
globalThis.fetch = async (url, options = {}) => {
  lastUrl = String(url);
  lastHeaders = options.headers ?? {};
  return reply();
};
const quietly = async (fn) => {
  const error = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
  }
};

const password = "correct horse battery staple";
const hash = sha1(password);
const others = "0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2";

reply = () => new Response(`${others}\r\n${hash.slice(5)}:3861493`);
check("A leaked password is caught", (await isPasswordBreached(password)) === true);
check("Only the first 5 hash characters are sent", lastUrl.endsWith(`/range/${hash.slice(0, 5)}`));
check("The full hash is never sent", !lastUrl.includes(hash.slice(5)));
check("The password itself is never sent", !lastUrl.includes(encodeURIComponent(password)) && !lastUrl.includes("horse"));
check("Padding is requested", lastHeaders["Add-Padding"] === "true");

reply = () => new Response(others);
check("A password not in the list passes", (await isPasswordBreached(password)) === false);

reply = () => new Response(`${others}\r\n${hash.slice(5)}:0`);
check("A padding entry (count 0) is not treated as a leak", (await isPasswordBreached(password)) === false);

reply = () => new Response(`${hash.slice(5)}:12`);
check("Works with Unix line endings and a single line", (await isPasswordBreached(password)) === true);

reply = () => new Response(`${hash.slice(6)}:12\n${hash.slice(5, 30)}:12`);
check("A partial match is not a leak", (await isPasswordBreached(password)) === false);

reply = () => new Response("Service unavailable", { status: 503 });
check("A server error gives 'unknown' (null), not a false pass", (await quietly(() => isPasswordBreached(password))) === null);

reply = () => {
  throw new TypeError("fetch failed");
};
check("A network failure gives null", (await quietly(() => isPasswordBreached(password))) === null);

reply = () => {
  throw new DOMException("The operation timed out.", "TimeoutError");
};
check("A timeout gives null", (await quietly(() => isPasswordBreached(password))) === null);

// The failure log must never contain the password or any of its hash.
let logged = "";
reply = () => new Response("nope", { status: 500 });
const error = console.error;
console.error = (...args) => (logged += args.join(" "));
await isPasswordBreached(password);
console.error = error;
check("Failure logs contain no password or hash", logged.length > 0 && !logged.includes("horse") && !logged.includes(hash.slice(0, 5)));

const emoji = "pässwörd 🔑 long enough";
reply = () => new Response(`${sha1(emoji).slice(5)}:1`);
check("Non-English characters are hashed as UTF-8", (await isPasswordBreached(emoji)) === true);

if (process.argv.includes("--live")) {
  globalThis.fetch = realFetch;
  check("LIVE: 'password123' is reported as breached", (await isPasswordBreached("password123")) === true);
  const random = randomBytes(24).toString("hex");
  check("LIVE: a random 48-character password is not", (await isPasswordBreached(random)) === false);
}

console.log(`\n${passed} of ${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
