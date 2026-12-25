# Release checklist

Run through this before every deploy. Everything must pass; if something fails, fix it or write down why it's accepted.

## Code checks

- [ ] `npx tsc --noEmit` shows no errors
- [ ] `npx eslint app lib scripts` is clean
- [ ] `npm run build` succeeds
- [ ] `npm audit --omit=dev` shows 0 vulnerabilities (or each one is documented in `docs/security-findings.md`)

## Tests

- [ ] `npm run test:safety` passes (free, no AI)
- [ ] `npm run test:mfa` passes (free, no AI)
- [ ] `npm run test:breach` passes (free, offline); add `-- --live` to also check the real Have I Been Pwned service
- [ ] If any prompt, character sheet, case or model changed: `npm run test:judge` and `npm run test:suspects` pass (about 30 cents)
- [ ] `npm run test:community` passes (free, offline)
- [ ] `npm run test:warnings` passes (free, offline)
- [ ] `npm run test:bans`, `npm run test:admin-users` and `npm run test:account` pass (free; Docker must be running, they use a throwaway local database)
- [ ] If the AI judge prompt or model changed: `npm run test:community-judge` passes (about 15 cents)
- [ ] If this release includes a migration: take a manual backup first (see key-management.md for the connection string), store it outside the project folder, and delete it after 7 days
- [ ] Every few months (and before deleting the only copy): test that a backup restores, by loading it into a throwaway local Postgres and checking the tables and row counts
- [ ] If this release includes a migration: apply it to production **before** pushing the code that needs it (Vercel deploys on every push). Migrations must only add things (columns with defaults, new tables) so the old code keeps working until the new code arrives. Learned from the 16 Dec 2026 incident.

## Secrets and settings

- [ ] `git status` shows no `.env` file, and no secret appears in the diff
- [ ] Every variable in `.env.example` is set in Vercel for production, with **production-only** values. Check the list in Vercel afterwards: a variable only counts once it appears there, and only after a redeploy
- [ ] The Anthropic workspace's monthly spend limit is set

## Policies

- [ ] `CONTACT_EMAIL` in `lib/site.ts` is Unveil's real address, not the placeholder
- [ ] Support numbers in `app/support-notice.tsx` were checked on the services' own websites (Lifeline, Kids Helpline)
- [ ] If anything about data changed: the privacy policy, [data-retention.md](data-retention.md) and `POLICIES_UPDATED` in `lib/site.ts` are updated
- [ ] `SECURITY_TXT_EXPIRES` in `lib/site.ts` is more than a month away

## After deploying

- [ ] The live site loads; log in, play a case and log out
- [ ] The live pages show Unveil's own **content**, `/admin` gives a 404 when logged out, and the `server` header says `Vercel`. A 200 status alone proves nothing: a suspended domain also returns 200. Learned from the 25 Dec 2026 incident
- [ ] No unanswered verification emails from the domain registrar (Cloudflare); ignoring one can take the whole site offline
- [ ] `/.well-known/security.txt` shows the real domain and email
- [ ] Security headers are present (check with the browser's DevTools, or a ZAP baseline scan)

## Resetting an admin's two-factor (lost phone and no recovery codes left)

Only do this for an admin you can confirm is really the person asking (in person, or another channel you trust).

1. In the Supabase SQL editor (or locally with `docker compose exec db psql …`), run, replacing the username:
   `delete from admin_mfa where user_id = (select id from users where username = 'NAME'); delete from admin_recovery_codes where user_id = (select id from users where username = 'NAME'); delete from sessions where user_id = (select id from users where username = 'NAME');`
2. The admin logs in again and sets up two-factor at `/admin/setup` (needs their password).
3. Record it in the incident log in incident-response.md.
