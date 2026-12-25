# Data retention

What Unveil stores, why, for how long, and what deletes it. This must always match the public [privacy policy](../../app/privacy/page.tsx). If one changes, change the other.

**Principle: data minimisation.** We only collect what the game needs, and we delete it as soon as we no longer need it.

## What we store

| Data | Where | Why | Kept for | Deleted by |
|---|---|---|---|---|
| Username | `users` | Identify the player, leaderboard | Until the account is deleted | Account deletion (profile page) |
| Password hash (Argon2id) | `users` | Log in; the password itself is never stored | Until the account is deleted | Account deletion |
| Session token hash | `sessions` | Keep players logged in | Until log out, or 30 days | Log out; hourly clean-up of expired rows (`lib/cleanup.ts`) |
| Hint purchases | `hint_purchases` | Apply hint penalties | Until the account is deleted | Account deletion (cascade) |
| Submitted theories, including free-text motives | `submissions` | Scores, profile history, leaderboard | Until the account is deleted | Account deletion (cascade) |
| Questions to suspects and replies | `interrogation_messages` | Continue conversations, enforce the question limit | Until the account is deleted | Account deletion (cascade) |
| Community cases: public part (story, suspects, evidence, locations) | `community_cases` | Let members write cases and others play them once published | Until the author deletes the case or the account. A removed case can't be deleted by its author (kept as a moderation record) until the account is deleted | Author deletes it on `/create`; account deletion (cascade) |
| Community cases: secret part (culprit, location, motive, explanation, marking notes) | `community_case_solutions` | Mark players' answers | Same as the case | Deleted with the case (cascade) |
| Review notes and the reviewing admin's id | `community_cases.review_note`, `reviewed_by` | Tell the author why a case was turned down or removed | Same as the case. If the admin's account is deleted, `reviewed_by` becomes empty | With the case |
| Reports about community cases: case, reason, optional note (max 300 characters, no links), time, reporter's account, and when and by whom it was closed | `community_reports` | Let players flag cases that break the rules; pause a case after 3 reports from accounts older than 24 hours; stop one person reporting the same case twice | Until the case is deleted. If the reporter deletes their account, the report stays with `reporter_id` empty. The reporter is never shown to the author or on the admin review page | Deleted with the case (cascade); `reporter_id` and `resolved_by` become empty when those accounts are deleted |
| Rate-limit counts | `rate_limits` | Stop abuse (password guessing, spam, AI costs) | Until the window ends (15 minutes to 24 hours) | Hourly clean-up |
| Security events | `security_events` | Spot attacks; admin dashboard | 30 days | Hourly clean-up |
| Admin two-factor secret (encrypted) and recovery code hashes (admins only) | `admin_mfa`, `admin_recovery_codes` | Admin log in | Until two-factor is reset or the account is deleted | Account deletion (cascade); manual reset |
| Suspension: when and why | `users.banned_at`, `users.ban_reason` | Keep a suspended player out, and tell them why | Until the suspension is lifted or the account is deleted | Lifting it (`/admin/users`); account deletion |
| Admin actions: which admin suspended, restored or deleted an account, whose, when and why | `admin_actions` | Hold admins to account; answer appeals | 12 months. If either account is deleted, its id becomes empty. A deletion is recorded without the deleted account's id or name | Hourly clean-up |
| AI usage totals (per day, feature and model: call and token counts only, no user or player text) | `ai_usage` | Estimate AI cost on the admin dashboard | 90 days | Hourly clean-up |
| Guest hints | The guest's own browser (cookie) | Apply hint penalties for guests | 1 day | The browser |

## Things to know about `rate_limits`

- IP addresses are stored only as a **keyed hash** (HMAC-SHA-256 with `IP_HASH_SECRET`), never in plain text.
- Login attempts are also counted per **username typed**, so a mistyped username can sit in this table for up to 15 minutes before it's deleted.
- Keys for logged-in players contain their user id (for example `answer:<id>`). These stay until their window ends, even if the account is deleted, then the clean-up removes them.

## Things to know about `security_events`

- Each row holds only an event **type**, the time, a short fixed label written by our code (for example `login-ip` or `wrong-password`) or, for community case events, the case's id, plus the user id where there is one and the keyed IP hash. **Never** passwords or anything a player typed. A case id stays in old events after the case is deleted, but then points at nothing.
- **Wellbeing flags** (the support notice was shown) are stored with **no user id and no IP hash**: only a count, so they can't be linked to a person.
- Rate-limit hits are logged **once per window**, so an attacker can't flood the table by repeating blocked requests.
- When an account is deleted, its events stay until they're 30 days old, but `user_id` becomes empty (`on delete set null`). The `account_deleted` event itself has no user id or IP hash.
- Writes happen after the response is sent (`after()`), so logging adds no delay and a logging failure never breaks the player's request.

## Things to know about `admin_actions`

- The row is written in the **same transaction** as the action, so a suspension or deletion can't happen without a record.
- The reason is chosen from a fixed list. There is no free text, so nothing personal can be typed into it.

## Data download

Players can download their data from the profile page, and suspended players from `/suspended` (password required, 5 per hour). `lib/account/export.ts` names every column on purpose. Left out: the password hash, session hashes, two-factor secrets, IP hashes, and who reported, reviewed or suspended. A test (`npm run test:account`) fails if a new table is linked to users, so each one gets a decision.

## What we never store

- Passwords in readable form.
- IP addresses in readable form.
- Text that triggered the [self-harm support notice](../../app/support-notice.tsx).
- Guests' answers and questions.
- Players' answers to community cases (marked, then thrown away).
- Analytics or tracking data. There are no analytics or advertising tools.

## Data sent to other services

| Service | What it receives | Its retention |
|---|---|---|
| Anthropic (Claude API) | Case details, motives typed by players, questions to suspects, and for community cases the author's motive and marking notes. Never usernames or IP addresses. | Under Anthropic's commercial terms; see its privacy policy |
| Have I Been Pwned (password check) | The first 5 characters of the SHA-1 hash of a new password, at sign-up. Never the password, its full hash, usernames or IP addresses. | Not stored by us; the service returns a list and keeps nothing linked to a player |
| Vercel (hosting) | Requests to the site, including IP addresses, in its own logs | Runtime logs kept for about 1 Hour on the Hobby plan, then deleted by Vercel. They can include IP addresses.
| Supabase (database) | Everything in the tables above | The free plan keeps **no backups**, so deleted data is gone immediately. A manual backup is taken before each migration (see the release checklist) and deleted after 7 days. |


## Account deletion

An account can be deleted by its owner (profile page, or `/suspended` while suspended; password required), or by an admin (only a suspended player, with a fresh two-factor code, the typed username and a reason). Both remove the `users` row. The database's `on delete cascade` foreign keys then remove that player's sessions, hint purchases, submissions, interrogation messages and community cases (with their solutions) in the same operation.

## Review

Check this table whenever a new feature stores data (images in Step 32 next), and update the privacy policy to match. Community cases were added on 17 Dec 2026, reports (Step 31) on 17 Dec 2026, and suspensions, the admin action log and data downloads (Step 33) on 25 Dec 2026. Note that the `community_reported` security event also links a reporter's account to a case, for 30 days like every security record.
