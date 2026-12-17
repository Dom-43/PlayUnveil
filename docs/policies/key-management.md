# Key management

Every secret Unveil uses, where it lives, and how to create, rotate and revoke it.

## Rules

1. **Secrets live only in `.env` (locally) and in Vercel's environment variables (online).** Never in code, commits, screenshots, chat messages or issue trackers.
2. **`.env` is git-ignored.** `.env.example` lists the names with empty values, so anyone setting up the project knows what's needed.
3. **One set of secrets per environment.** The keys on the developer's laptop are never the same as production's, so a leak from one doesn't expose the other.
4. **Secrets are generated randomly**, never chosen by hand: `openssl rand -hex 32` (or the provider's own generator).
5. **Never use the `NEXT_PUBLIC_` prefix for a secret.** Next.js sends those variables to every visitor's browser.
6. **Least privilege:** each key gets only the access it needs, and spending is capped where possible.
7. **Two-factor authentication is on for every account that controls Unveil:** GitHub, Vercel, Supabase and the Anthropic Console (authenticator app or passkey, not SMS).

## Inventory

| Secret | Used for | Where | Created with | Rotate |
|---|---|---|---|---|
| `POSTGRES_PASSWORD` / `DATABASE_URL` | Connecting to the database | `.env`; Vercel (production uses Supabase's credentials) | `openssl rand -hex 24` locally; Supabase's generator in production | Yearly, and immediately if leaked |
| `ANTHROPIC_API_KEY` | The AI judge and suspects | `.env`; Vercel | Anthropic Console | Every 90 days, and immediately if leaked |
| `IP_HASH_SECRET` | Keyed hashing (HMAC) of IP addresses for rate limiting | `.env`; Vercel | `openssl rand -hex 32` | Yearly, and immediately if leaked |
| `MFA_ENCRYPTION_KEY` | Encrypting admin two-factor secrets (AES-256-GCM) | `.env`; Vercel | `openssl rand -hex 32` | Only if leaked (rotating it means every admin sets up two-factor again) |

## Rotation procedures

### `ANTHROPIC_API_KEY`
1. In the Anthropic Console, create a new key (name it after the environment and date, e.g. `unveil-prod-2027-03`).
2. Put it in `.env` (local) or Vercel's environment variables (production), then restart or redeploy.
3. Test it: submit a theory, or run `npm run test:judge` locally.
4. Delete the old key in the Console.
5. Check that the workspace's **monthly spend limit** is still set.

### `IP_HASH_SECRET`
1. Generate a new value with `openssl rand -hex 32` and replace it in `.env` or Vercel, then restart or redeploy.
2. Side effect: current rate-limit counts reset, because the hashed keys change. That's harmless, and old rows are deleted automatically within the hour.

### `MFA_ENCRYPTION_KEY`
1. Generate a new value with `openssl rand -hex 32` and replace it in `.env` or Vercel, then redeploy.
2. Old secrets can no longer be decrypted, so reset two-factor for every admin (see the release checklist, "Resetting an admin's two-factor"). Each admin then sets it up again with their authenticator app.
3. Never put the same value in local and production.

### Database password
1. Locally: change `POSTGRES_PASSWORD` and `DATABASE_URL` in `.env`, then recreate the container (`docker compose down` and `docker compose up -d --wait`; the data volume is kept, but the password inside Postgres must also be changed with `ALTER USER`).
2. Production: reset the password in Supabase, update `DATABASE_URL` in Vercel, redeploy.
3. Test that log in works.

## Rotation log

| Date | Secret | Environment | Reason (scheduled / leak / other) |
|---|---|---|---|
| 2 Dec 2026 | `IP_HASH_SECRET` | local | initial (generated with `openssl rand -hex 32`) |
| 7 Dec 2026 | `ANTHROPIC_API_KEY` | production | initial: workspace `unveil-production`, $3 monthly limit, expires in 90 days |
| 7 Dec 2026 | `IP_HASH_SECRET` | production | initial; different value from local |
| 7 Dec 2026 | Database password | production | reset: special characters broke the connection URL; replaced with a long alphanumeric password |
| 15 Dec 2026 | `MFA_ENCRYPTION_KEY` | local | initial (generated with `openssl rand -hex 32`) |
| 16 Dec 2026 | `MFA_ENCRYPTION_KEY` | production | initial; different value from local; stored in Vercel as a Secret, Production only |

- Note these keys expire around 28th February 2027
## If a secret leaks

Follow the "A secret was leaked" playbook in [incident-response.md](incident-response.md). In short: **rotate first**, investigate second.
