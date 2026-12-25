# Unveil

**An AI detective game, built as a security project.** Players read the evidence, question AI-played suspects and work out who did it, why and where. An AI judge marks their reasoning. Members can also write their own cases for other players.

Live at **[playunveil.app](https://www.playunveil.app)** (beta).

> **About this repository.** This is the public copy of the code. The live game's cases are not published, so their answers stay secret. Two sample cases ("The Missing Tip Jar" and "The Midnight Transfer") take their place and use exactly the same structure and protections.

## Why it's interesting from a security point of view

Unveil puts untrusted input in front of an AI and in front of other players, then keeps score. That makes it a small but realistic target:

- **Players try to cheat:** reading answers from the browser, brute-forcing the leaderboard, tricking the AI judge.
- **Players attack the AI:** prompt injection against the judge and the suspects, attempts to leak instructions, multilingual and encoded attacks.
- **Players attack each other:** player-written cases are shown to others and fed to the AI, so a case author is treated as untrusted too.
- **Players can be at risk:** the game watches for signs that a real person may be in danger, not just a character.

## Security design highlights

| Area | What's in place |
|---|---|
| **Answer protection** | Solutions, marking guides and hint texts live in `server-only` modules; the build fails if browser code imports them. Points are decided on the server. |
| **Authentication** | Argon2id password hashing, a minimum of 12 characters, a breached-password check through Have I Been Pwned (k-anonymity: only 5 characters of the SHA-1 hash leave the server, with padding), and timing-safe login for unknown usernames. |
| **Sessions** | 256-bit random tokens; only the SHA-256 hash is stored. `httpOnly`, `sameSite`, `secure` cookies. |
| **Admin access** | The admin role can only be granted with SQL. Non-admins get a real 404 before the page renders (`proxy.ts`), and every admin page and action checks again. |
| **Admin two-factor** | TOTP (RFC 6238, tested against the RFC vectors), secrets encrypted with AES-256-GCM with the user id as associated data, replay protection, rate-limited guesses, hashed one-time recovery codes. |
| **AI judge** | Trusted instructions in the system prompt only; player text tagged and escaped; a strict output schema (`full` / `half` / `none`); fails closed; daily site-wide cap. |
| **AI suspects (least privilege)** | Each suspect's AI receives only that character's own sheet, never the solution, so even a complete jailbreak can't confess to something it was never told. Output is checked against a per-suspect `neverSay` list. |
| **Community cases** | Strict Zod validation (unknown fields refused, hidden characters and links refused), ownership checked inside every query (IDOR-proof), row locks against race conditions, and a two-factor admin review before anything goes public. The author's text reaches the AI only as tagged data, and the community judge can return a verdict but no free text. |
| **Moderation** | Reports (one open report per player per case, enforced by a partial unique index), automatic reviewer warnings, and an automatic pause after 3 reports from established accounts, race-tested with a row lock. |
| **Suspensions and deletion** | A suspension takes effect on the player's next request and is only revealed after the correct password. Suspending or deleting needs a fresh two-factor code; only an already suspended player can be deleted, and admins can't be. Each action is written to an audit log in the same transaction, so nothing happens without a record. |
| **Data requests** | Players can download or delete their own data after re-entering their password, even while suspended. Suspended players get a session that opens one page only: the normal login check ignores it, so new pages are closed to them by default. |
| **Abuse limits** | Database-backed rate limits on every sensitive action. IP addresses are stored only as keyed HMAC-SHA-256 hashes. |
| **Database** | Parameterised queries (Drizzle), Row Level Security on every table, TLS with certificate verification to the hosted database. |
| **Monitoring** | Security event log (30-day retention), AI cost tracking and an admin dashboard with automatic warnings. |
| **Player safety** | Two independent checks for self-harm risk (an instant phrase check and an AI flag), showing a fixed support notice instead of a game reply. |
| **HTTP** | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy. |

## Testing

| Suite | What it covers | Cost |
|---|---|---|
| `npm run test:community` | 42 tests on case validation: hidden fields, injection characters, size limits, answer separation | Offline |
| `npm run test:warnings` | 34 tests on the reviewer's automatic warnings, including false positives, **mutation-tested** (11 deliberate bugs, all caught) | Offline |
| `npm run test:mfa` | 31 tests: RFC 6238 vectors, encryption, tampering | Offline |
| `npm run test:breach` | The breached-password check, against a fake service (`-- --live` uses the real one) | Offline |
| `npm run test:safety` | The self-harm phrase check (at-risk messages caught, story sentences ignored) | Offline |
| `npm run test:bans` | 42 tests on suspensions: every login path, races, audit log failures, retention | Offline, local Docker database |
| `npm run test:admin-users` | 74 tests on the admin tools: stolen sessions, reused two-factor codes, forged ids, deletion | Offline, local Docker database |
| `npm run test:account` | 42 tests on the suspended login, data download and deletion, including a check that no other player's data is in the file | Offline, local Docker database |
| `npm run test:judge` | Prompt-injection attacks against the real AI judge | ~15 cents |
| `npm run test:suspects` | Jailbreak and consistency tests against a real AI suspect | ~10 cents |
| `npm run test:community-judge` | 15 attacks where the **case author** is the attacker | ~15 cents |

The three database suites were **mutation-tested**: 55 of 57 deliberate bugs were caught, and the other two are harmless because a second check does the same job.

Plus manual testing in the browser for IDOR, stored XSS, review bypass, race conditions and answer leakage, and OWASP ZAP baseline scans. Every test, result and limitation is recorded in [`docs/security-findings.md`](docs/security-findings.md).

## Findings and incidents

The project keeps an honest record of what went wrong:

- **[Weaknesses log](docs/security-findings.md#6-weaknesses-log):** 23 entries, each fixed, mitigated or explicitly accepted with a reason, for example a cookie-based hint bypass (fixed), brute-forcing the leaderboard (fixed by design), and the Report button as a weapon (mitigated, with the remaining risk stated).
- **Bugs found by testing before release,** for example a duplicate-report rule that also blocked legitimate re-reports, and a race where simultaneous reports missed the automatic pause (it failed 4 times in 5 without the row lock).
- **[Incident log](docs/policies/incident-response.md):** three real production incidents. Twice, code was deployed before its database migration; the fix is a pre-push hook that asks for confirmation before a push containing new migrations. Once, the registrar suspended the domain over an unfinished verification, and status-code checks missed it because the suspension page also returned 200; release checks now look at page content.

## Policies

[`docs/policies/`](docs/policies/) holds the operational side: data retention, key management and rotation, incident response, the release checklist and product principles. The site's own privacy policy, terms and `security.txt` (with a vulnerability disclosure policy) are in `app/`.

## Running it locally

Requirements: Node.js, Docker, and an Anthropic API key for the AI features.

```bash
cp .env.example .env          # fill in the values; generate secrets with: openssl rand -hex 32
docker compose up -d          # local Postgres, bound to 127.0.0.1
npm ci
npx drizzle-kit migrate
npm run dev
```

## Stack

Next.js 16 (App Router, Server Actions), TypeScript, Drizzle ORM, PostgreSQL (Supabase in production), Zod, the Claude API, Vercel and Cloudflare.

## Reporting a vulnerability

Please follow the disclosure policy at [playunveil.app/security](https://www.playunveil.app/security) rather than opening a public issue.
