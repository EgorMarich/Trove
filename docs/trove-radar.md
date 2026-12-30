# Trove Radar

## Enable and validate

1. Apply the new idempotent PostgreSQL migration `backend/db/migrations/018_trove_radar.sql` (from backend: `pnpm db:migrate`, using the existing configured DATABASE_URL).
2. Start the backend and frontend with the usual environment, configured database and real provider credentials. Radar does not store prices in Redis or depend on a surviving process cache after a watch is created.
3. Background Booking.com checks are disabled by default. Validate the exact product's display price and currency with the provider sandbox/production access and quota/partner terms before enabling `RADAR_WORKER_ENABLED=true` in the backend process environment. Restart the backend. The worker claims at most eight due watches each minute, schedules their next attempt six hours later, times out individual requests after 15 seconds and coalesces identical references in a batch. Delays are possible due to backlog/provider availability.
4. Run `pnpm test:radar` in each of frontend and backend. Existing comparison and search tests can also be run with their respective scripts.

## Product behavior
- A signed-in user saves the exact offer from the tour detail page. The API resolves the offer on the server, validates the displayed observation timestamp (must be within 15 minutes), and never accepts a client price or provider request payload. Up to 10 unique subscriptions per account; expired subscriptions count until removed.
- For Sletat, the existing provider has no working price-check API. A watch records subsequent **matching live search observations** (not paginated cached search results). Exact offer ID, hotel, date, itinerary, duration, meal, room, adult composition, currency and price basis must match. Ambiguous duplicates are ignored. Explicit supported currency and guest count, with no children, are required. If the offer disappears or has a new ID, Radar does not infer a price or availability. Observations are best effort and may also come from the opt-in background search below.
- For Booking.com, a watch persists product/accommodation ID, check-in/out, adults, currency and booker country. Its scheduled recheck selects the same product's display price (not another room, accommodation-level price, or a different price basis). A missing exact product, currency mismatch or API problem never creates an invented point. The background worker can run after restart without needing the original in-memory offer cache.
- History records the initial price and later changed observed prices only (last 100 retained; last 12 displayed). The current price observation timestamp moves forward even if the amount is unchanged. Price observations do not guarantee that a tour is bookable or that fees are included.
- Users choose 1%, 5% (default), or 10% relative to initial price or last price-drop signal. Sub-threshold drops accumulate against that anchor. An increase does not reset the anchor. Repeating or older observations cannot create a new signal. The alert is stored transactionally with the history point; unread count and mark-all-read are account scoped. Recent signals appear in `/account/radar`; no email, SMS or push delivery is claimed.
- On the start date (UTC), new checks and observations stop. A user may remove a subscription, which deletes its history and alerts. The old offer detail link may stop resolving when the provider cache expires; the persisted history remains.
- Analytics: `radar_watch_created`, `radar_opened`, `radar_offer_clicked` use the existing event pipeline.

## Manual end-to-end smoke test (requires live app, PostgreSQL, provider)
1. Open an eligible offer as guest, click 'Следить за ценой', log in and confirm the return to the offer. Select a threshold and subscribe. Open the account Radar page.
2. Restart the backend, then check that the subscription and its first price remain. Attempt to subscribe to the same exact reference twice, then create an eleventh distinct watch and verify the limit.
3. With a controlled provider fixture/staging source, observe an exact matching lower Sletat price, a different room and a stale observation. Only the first should create a change; a threshold crossing should produce one unread signal. Repeat with an unchanged and then an increased price.
4. In Booking.com sandbox, check that the exact product is selected when the response lists multiple products. Verify that missing product and currency mismatch do not record new prices. Enable the worker only after this check. Use an authorized staging DB to move next_check_at into the past and observe one worker cycle.
5. Open a second account: verify subscriptions and read-state are isolated and attempts to delete another account's watch return 404. Delete your own subscription; confirm it and all its points disappear.
6. Inspect layout and interactions at desktop/mobile widths, with disabled worker, PostgreSQL unavailable, invalid/expired offer, no history, and threshold notifications.

Full Nuxt build and live DB/provider/browser integration are required before merging/deploying this feature; the unit tests cover normalizing exact offers, quote extraction, date and currency validation, threshold and observation decisions, and display labels.

## Sletat package refresh pilot

Apply migration 028 with pnpm db:migrate in backend before starting the new code. Keep RADAR_SLETAT_ENABLED=false until the provider confirms scheduled GetTours searches are allowed for the account and the request budget is known. After staging validation set RADAR_SLETAT_ENABLED=true on the backend and restart. SLETAT_LOGIN and SLETAT_PASSWORD must be configured. RADAR_WORKER_ENABLED controls Booking.com independently. Disable the Sletat flag and restart to stop background searches without losing watches or foreground observations.

One group is eligible six hours after its last observation or previous attempt, whichever is later. A PostgreSQL gate across replicas permits one new search per 15 minutes (at most 96 starts/day, fewer with backlog). Each search can make several HTTP requests including dictionary loads, polling and result retrieval. This is a conservative application setting, not a provider quota. Monitor the checked, matched and failure fields of the radar package search processed log before expanding.

Only active adult-only RUB watches with future departures are eligible. The first page is requested for the same departure city, destination, adults, date and exact nights. New watches also narrow by hotel ID. Older watches may search more broadly. In both cases the full fingerprint including hotel and operator offer ID must still match. No cross-ID substitution. An incomplete response, missing match, conflicting amounts or network failure updates the attempt result only. Prices are search observations, not availability guarantees. This job leaves the interactive offer cache untouched and cannot restore expired booking links.

Staging smoke test: create an eligible watch, wait for its due time and inspect the last attempt and price history in /account/radar. Compare the exact variant with a fresh foreground search. Verify the partner contract, hotel filter and match rate with live inventory before enabling production. No credentials are required for the disposable CI fixture in production-readiness.test.mts.
