# Product principles

Rules every Unveil feature must follow. If a feature can't meet them, it doesn't ship.

## Honesty

- **No fake testimonials, reviews, quotes, ratings or player counts.** Every number shown on the site comes from the real database. If there's nothing real to show, show nothing.
- **No dark patterns:** no fake countdowns, fake scarcity ("only 2 spots left!"), pre-ticked boxes or confusing wording designed to trick people.
- **Say when it's AI.** Anything written or judged by AI is labelled as such (the answer form and the interrogation panel already are).
- **The cases are fiction.** No real people's names or likenesses in cases or images.

## Payments (if Unveil ever charges)

Unveil is free today. If paid features are ever added:

- **Cancelling must take fewer clicks than signing up**, and must be possible online, without contacting anyone.
- **Free trials must remind people before they are charged**, by email at least 3 days before the trial ends, stating the price and how to cancel.
- **Prices are shown in full, including tax, before payment.** No hidden fees.
- Follow the Australian Consumer Law, including its rules on subscription traps and unfair contract terms.

## Uploads and images (Step 32)

- **Storage buckets are never public.** Images are served through short-lived signed links.
- **Players can delete their own uploads at any time**, and deleting an account deletes all of its uploads.
- **AI editing only on AI-generated images, and never of real people.**
- Uploaded files are checked for type and size, and their metadata (such as GPS location) is stripped.

## Player safety

- **Any feature where players type free text sent to an AI must include the self-harm response:** the instant phrase check (`lib/safety.ts`), the AI signal, and the fixed [support notice](../../app/support-notice.tsx).
- Support numbers are re-checked before every launch and at least every 6 months.
- Players must be 16 or older.

## Privacy and security

- **Collect only what the feature needs**, and add it to [data-retention.md](data-retention.md) and the privacy policy before it ships.
- **Check everything on the server.** The browser is never trusted for access, limits, scores or validation.
- **Every AI feature gets a red-team script**, and those scripts are re-run after every prompt or model change.
- **Every AI feature has limits:** per player, per IP address for guests, and a site-wide daily cap.

## Accessibility

- Respect "reduce motion": animations are turned off for visitors who ask for that.
- Text stays readable (good contrast), and everything works with a keyboard and a screen reader.
