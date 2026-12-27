# Trove — Telegram Foundation

This increment introduces one private bot and an entry screen for a Mini App. It uses the existing Trove accounts, database, session cookie and HTTPS frontend. It does not create a Telegram channel, send marketing campaigns, publish offers, or enable booking/payment. Existing site design is unchanged.

## Configure a test bot

1. Create a separate test bot with BotFather. Keep the token out of Git, logs and the browser. Do not reuse the production bot/database for testing.
2. Run migrations (`pnpm --dir backend db:migrate`); migration 021 is additive.
3. Deploy the site and API via HTTPS at a single origin. Set backend-only environment:
   - `TELEGRAM_ENABLED=true`
   - `TELEGRAM_BOT_TOKEN` from BotFather
   - `TELEGRAM_BOT_USERNAME` without @
   - `TELEGRAM_WEBHOOK_SECRET` (32–128 URL-safe characters; generate e.g. `openssl rand -hex 32`)
   - `FRONTEND_ORIGIN=https://your-domain.example`, `DATABASE_URL`, Redis as usual.
   - Production compose passes these through only to backend. For HTTPS beta configure the same origin and proxy /api to backend; do not use localhost HTTP for Telegram.
4. Restart backend with these variables. From the backend environment run `pnpm --dir backend telegram:setup`. It verifies bot identity, configures the command menu, web app menu button and webhook at `/api/telegram/webhook`. The command changes the selected bot; run only after checking test credentials and deployment readiness. If running a built container without tsx, run from a secured checkout with dependencies and the same environment.
5. In a private conversation with the bot send /start, then open Trove using the button. Test Telegram iOS, Android, desktop and web. Telegram Web may restrict third-party cookies; the integration does not relax session cookie security. Test on a real device before enabling public traffic.
6. Existing users: site account → Telegram → enter account password → open one-time link in bot → back on site, check Telegram account name and ID suffix, explicitly confirm. If link exists on another profile, no account merging. New users must explicitly create a separate profile. No phone/email is invented; no password is created for a Telegram-only account.

## Security / operations

- initData validated server-side with Telegram HMAC, duplicate-field/age checks and one-time proof per bot. New Telegram sessions last 7 days, cannot access staff routes, and stop authenticating if the user becomes suspended or privileged. Existing password login remains unchanged.
- Link challenge lifetime 10 minutes, bound to the existing password session, opaque code stored hashed and claimed only from a secret-authenticated private webhook; final confirmation happens on site. Password re-entry and existing CSRF protections remain in force.
- Service replies only: /start, /help, /settings, /stop. No personal recommendations, subscription opt-in or channel broadcasts in this increment. Contacts start paused; /stop remains paused. Do not interpret bot reachability as marketing consent.
- Webhooks are deduplicated and write transactionally to the outbox. Worker claims queued replies using row locks. Explicit Telegram 429 retries are bounded; uncertain network/5xx outcomes are marked uncertain rather than blindly resending. Check outbox states using trusted database access. No raw initData, password, bot token or raw webhook bodies are stored/logged. Expired link/proof rows are cleaned; terminal webhook/outbox rows retained for 30 days.
- Disable backend feature with TELEGRAM_ENABLED=false and remove webhook/menu through Telegram when decommissioning. Existing Telegram sessions expire normally; if required, revoke them via DB/admin procedure. Re-enabling with another bot requires a deliberate account migration; don't use production identities with test credentials.
- `pnpm --dir backend test:telegram` runs offline validation. `test:telegram-integration` requires disposable PostgreSQL + Redis, NODE_ENV=test, TROVE_DISPOSABLE_TEST_DB=true, PAYMENT_PROVIDER=disabled and migrated schema. CI invokes it without real Bot API requests.

## Next increment

Mini App Core: mobile search and package cards, shared favorites/radar, offer details, attribution/deep links. Then notification consent/preferences and private recommendations, followed by editorial channel publication with preview and manual confirmation. Before public launch check privacy notice, account recovery/disconnect policy, and real-device end-to-end.
