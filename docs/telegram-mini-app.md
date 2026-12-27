# Trove — Mini App Core

The Telegram integration uses the same Nuxt application, API, offer identifiers and authenticated account as the website. It is not a second catalog or mock booking engine. The configured bot is `@TroveTravelBot`; no credentials or real domain are checked in.

## Local review before deployment

Start the existing backend, PostgreSQL and Redis according to their normal local instructions. Run the existing database migrations, including 021. Keep `TELEGRAM_ENABLED=false` and do not use a real Telegram bot token for local HTTP.

```bash
pnpm --dir frontend install
pnpm --dir frontend dev
```

Open **http://localhost:3000/telegram?preview=1** (adjust the port if Nuxt uses another). The flag exists only in Nuxt development mode. It is a visual/browser preview, not Telegram identity verification. Build/production ignores the flag. Real API credentials, domain rules, CSRF, account login and server permissions remain unchanged. No demo profile or synthetic Telegram initData is created. If the backend is offline, UI can be reviewed but real destinations/results and private data will not load. An ordinary local website login is required for Favorites and Radar; return to the preview after login. If a nested path is refreshed directly, add `?preview=1` again or reopen the root preview.

## Screens and reuse

- `/telegram`: welcome, original Trove logo and sticker assets, same country/guest/date search form with mobile presentation, Radar and comparison banners.
- `/telegram/search`: dedicated form and return to last search.
- `/telegram/tours`: shared URL filters and provider search, existing tour cards, pagination, comparison tray.
- `/telegram/tours/:id`: same detail page and current commercial boundaries. Existing offer validation and attribution stay intact.
- `/telegram/favorites`, `/telegram/compare`, `/telegram/radar`: reuse the current pages and APIs; compare selections remain browser-local, favorites and tracked prices use the existing account.
- `/telegram/profile`: real account, saved features, full site personal area and logout. The full account and linking flows stay on the website. No personal recommendations in chat or channel posting are activated.

Only the Mini App routes have the bottom navigation and Telegram launch gate. Shared links map to these routes only while inside the Mini App; outside, existing paths, visual cards and desktop presentation are unchanged. Share links for comparisons remain public website URLs. The verified parent requires signed Telegram login before rendering real child views. The local development preview never bypasses backend permissions. Optional Telegram BackButton, insets and selection haptics gracefully degrade on older clients; reduced motion is supported.

## Connect the real bot after deployment

Follow [Telegram Foundation](telegram-foundation.md). Set the **new** bot token privately on the backend, `TELEGRAM_BOT_USERNAME=TroveTravelBot` (without @), HTTPS `FRONTEND_ORIGIN`, a generated webhook secret and enable the flag once the test deployment is ready. Run `pnpm --dir backend telegram:setup`. Its menu opens the deployed origin followed by `/telegram`. Do not reuse an exposed token or place secrets into Git. The public domain is deliberately not hardcoded. Do not execute setup against production until you have verified the selected bot and HTTPS API.

## Test checklist

1. Local: open the preview, test 320–480px and wider viewport, search destinations, date dialog, guest controls, catalog filters and back to the last search. Provider availability and unsupported children are handled by existing search rules.
2. Tap a tour, add/remove favorites, compare up to three, open Radar and subscribe to a supported observed offer. Check overlays/tray and the bottom bar don't overlap. Verify desktop site behavior is unchanged.
3. On staging: open Mini App from @TroveTravelBot, sign in as new Telegram account and as a linked site account. Verify a mismatched account cannot enter, and a production browser URL with `?preview=1` does not bypass login. Check logout, native back, safe areas, iOS/Android/Desktop/Web and unavailable provider states. Telegram Web may block some cookies; don't weaken cookie security.
4. `pnpm --dir frontend test:telegram-mini` for route isolation and SDK fallback tests, plus existing suite and CI Nuxt build. UI/device tests and actual Telegram delivery require the HTTPS deployment.

Next: notification preferences/opt-in, personalized Radar and offer alerts in the private bot, then editorial channel campaigns with admin review.
