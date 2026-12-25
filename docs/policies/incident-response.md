# Incident response plan

An **incident** is anything that harms, or could harm, players' data, the site's availability, or our accounts and money. Examples: a leaked secret, someone getting into the database, the AI leaking case solutions, a sudden spike in AI costs, or a security report from a researcher.

The goal is to act calmly and in the right order. **Contain first, investigate second.**

## Severity

| Level | Meaning | Examples | Respond within |
|---|---|---|---|
| **High** | Player data exposed, or an attacker has access | Database credentials leaked; another player's data readable; admin access gained | Immediately |
| **Medium** | A secret leaked but no sign it was used, or real money at risk | API key in a public commit; AI cost spike; solutions leaking through the AI | Same day |
| **Low** | A weakness with no current impact | A new vulnerability report; a dependency warning | Within 7 days |

## The six steps

1. **Detect and record.** Write down what happened, when it was noticed, and how. Start an entry in the [incident log](#incident-log) straight away.
2. **Contain.** Stop the damage from spreading: revoke the leaked key, take the affected feature offline, or put the site into maintenance. Don't delete evidence while doing this.
3. **Investigate.** Work out what was affected, since when, and how it happened. Check logs, the database and `git log`.
4. **Fix.** Close the hole for good, not just the symptom. Add a test, rate limit or check that would have caught it.
5. **Recover and notify.** Restore normal service. Tell affected players what happened, what data was involved, and what they should do (see [Notifying people](#notifying-people)).
6. **Learn.** Within a week, write a short review: what went well, what didn't, what changes. Update [security-findings.md](../security-findings.md) and these policies.

## Playbooks

### A secret was leaked (API key, database password, `IP_HASH_SECRET`)
For example: `.env` committed to git, a key pasted in a screenshot, or a key shown in an error message.
1. **Revoke or rotate it immediately**, following [key-management.md](key-management.md). Do this first: removing it from git doesn't help, because copies may already exist.
2. Check whether it was used: the Anthropic Console's usage page for the API key; Supabase logs for the database.
3. If it was in git, remove it from the current files and treat the old value as public forever. Rewriting git history is optional; rotating the key is not.
4. Record it in the incident log.

### Someone may have accessed the database
1. **Rotate the database password** and update it in Vercel; this also cuts off the attacker's connection.
2. **Log every player out:** `delete from sessions;` (everyone simply logs in again).
3. Rotate `IP_HASH_SECRET` and the Anthropic API key in case they were reachable too.
4. Work out what was read or changed. Passwords are Argon2 hashes and session tokens are only stored as hashes, so they can't be used directly. Usernames, scores and free-text answers may have been exposed.
5. Notify players (see below).

### The AI leaks case solutions or misbehaves
1. If it's being exploited, temporarily lower the daily caps (`ai-judge-daily`, `ai-suspect-daily`) or disable interrogations for that case.
2. Reproduce it, then add the attack to `scripts/judge-tests.mjs` or `scripts/suspect-tests.mjs` so it stays fixed.
3. Fix the prompt, character sheet or guardrail, then re-run all red-team scripts before re-enabling.

### AI costs spike
1. Check the Anthropic Console usage page. The monthly spend limit is the last line of defence.
2. Look at the `rate_limits` table for the keys with the highest counts to find the source.
3. Lower the daily caps, and if needed rotate the API key (in case it leaked).

### Someone may have an admin password (dashboard warns about failed two-factor checks)
1. Change that admin's password, and delete their sessions: `delete from sessions where user_id = (select id from users where username = 'NAME');`
2. Check the dashboard's recent events for where the attempts came from (IP hash) and whether any check passed.
3. If a recovery code was used and it wasn't the admin, also reset their two-factor (release checklist) so new recovery codes are made.

### A security researcher reports a problem
1. Reply within 7 days, as the [security policy](../../app/security/page.tsx) promises, to confirm receipt.
2. Reproduce it, rate its severity using the table above, and handle it as an incident.
3. Keep the reporter updated, and thank them (by name, if they agree) once it's fixed.
4. Honour the safe harbour: no legal action against good-faith research that followed the policy.

## Notifying people

- **Players:** if their personal data was, or may have been, accessed, tell them within 72 hours of confirming it: what happened, what data, what we did, and what they should do (for example, change a password they reused elsewhere).
- **The OAIC:** Australia's Notifiable Data Breaches scheme may not legally apply to a small, non-commercial project, but Unveil follows its approach anyway. If a breach is likely to cause serious harm, consider notifying the Office of the Australian Information Commissioner.
- **Providers:** report problems on their side to Vercel, Supabase or Anthropic directly.

## Useful contacts

| Who | Where |
|---|---|
| Anthropic (API keys, usage) | console.anthropic.com |
| Vercel (hosting, environment variables) | vercel.com dashboard |
| Supabase (database, credentials) | supabase.com dashboard |
| OAIC | oaic.gov.au |
| Our security contact | The address in `lib/site.ts` (`CONTACT_EMAIL`) |

## Incident log

Add a row for every incident, however small.

| Date | Severity | What happened | Action taken | Review written |
|---|---|---|---|---|
| 15 to 16 Dec 2026 (about 18 hours) | Medium (availability only) | Step 29 code was pushed before its database migrations ran in production. Pages for logged-in players (and `/admin`) returned a server error because the `role` column didn't exist yet. Found during the 29f release checks (a probe of `/admin` returned 500 instead of 404); Vercel logs confirmed the failed queries. | Took a manual backup, applied migrations 0005 to 0008, re-tested (404s back, no new errors). The migrations only add columns and tables, so applying them under the live code was safe. Release checklist updated: migrate first, push second. | Yes (this row): no data exposed; cause was the order of release steps. |
| 16 Dec 2026 (evening, under an hour) | Low (one page) | The first two parts of the community case builder (Step 30a and 30b) were pushed before migration 0009 ran in production. Logged-in players saw a new Create link, and the Create page returned a server error because its tables didn't exist. Found during an end-of-day `git status` check; no other page used the tables. | Took a manual backup (54 tables), applied migration 0009 (adds two tables only), and confirmed both tables exist with Row Level Security on and the Create page loads. Second time today the code reached production before its migration: a pre-push reminder is planned. | Yes (this row): no data exposed. |
| 25 Dec 2026 (found and fixed the same day; start unknown, after 17 Dec) | High (whole site unreachable) | Cloudflare Registrar suspended `playunveil.app` because a verification it required had not been completed. Every address showed Cloudflare's suspension page instead of Unveil. Found during the Step 33 release checks: the new Terms were missing and `/admin` returned 200 instead of 404. Two checks earlier that day missed it, because they only looked at status codes and the suspension page returns 200 for every path. | Confirmed Unveil itself was healthy by asking Vercel directly, bypassing the domain. The owner completed the verification and the domain came back. Retested by page content and the `server: Vercel` header. Release checklist updated: check content, not only status codes. | Yes (this row): no sign that player data was exposed; the app and database weren't affected. Still to do: an uptime monitor that looks for text on the page. |
