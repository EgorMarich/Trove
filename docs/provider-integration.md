# Trove: provider integration audit and rollout

## What changed and why

Package search and hotel stays are distinct products. `GET /api/tours` searches package providers only; `GET /api/hotels/search?destination=Amsterdam&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&guests=2` searches Booking.com hotel products (currently first provider page only). Dates on the hotel endpoint mean check-in/check-out, not a departure range. Results have `inventory: "hotel"`; they are excluded from package comparisons. The existing tour cards, logo, and Figma are untouched. Hotel-specific catalog UI, pagination and location picker are separate follow-up work.

### Sletat
- A search now starts GetTours once, polls GetLoadState at >=1.6 s intervals, then reads GetTours with requestId/updateResult=1. There is a bounded polling window (~23 seconds, plus HTTP time). Incomplete or failed operators mark the result partial/limited; this is not exhaustive inventory.
- The operator/source ID and country ID are different fields. Offer IDs contain both the source and offer ID. The server retains requestId, sourceId, countryId and offerId for actualization. Old cached offer links require a fresh search.
- Search requests enable descriptions, hotel facilities and full-price/tax flags also when reading the result. Unconfirmed currencies/invalid numeric prices are excluded instead of silently treating them as RUB. Full price is separate.
- Enable `SLETAT_ACTUALIZATION_ENABLED=true` only after Sletat confirms this method is allowed for the account. The detail page then offers an explicit refresh, calling `POST /api/tours/:id/details?provider=sletat`. Selected available services and the returned quote are shown separately from the search quote. Pending, unavailable, missing data and errors are distinct. It does not book anything or imply a seat is reserved. Some operators or license tiers will not return detailed resources, operator name or prices; do not synthesize them. The feature cannot retrieve arbitrary IDs supplied by clients.
- Detail refresh is limited per caller and deduplicated/cached for 60s by request context. Search-quote caches are bounded in-process (30 minutes, 3000 offers per provider). This is not permanent storage; a restart or another replica can lose the quote. Migrate ephemeral references to a shared Redis store before multi-instance production. Sletat Radar remains passive, because these search contexts are short-lived.
- Ask Sletat support for actualization authorization, limits, detailed flight/transfer/insurance resources, online order/booking availability, cancellation and price-change contract. Hotel facilities and room metadata vary by destination/provider.

Official contract: https://wiki.sletat.ru/w/Шлюз_поиска_туров_(json)

### Booking.com
- Demand API v3.2 uses the requested booker currency inside nested display prices, and availability data is an array. Exact property + product + dates + adults + currency + booker country must match. No first-room substitution, no fabricated room/photo, no default-city substitution for an unknown destination.
- Property names/descriptions/photos come from /accommodations/details, separate from live search. The standalone hotel search returns sell inventory for one room and all requested adults; it deliberately excludes net-rate inventory. The search display amount is not the final payable order price.
- Search, price checks, Radar and the booking orchestrator share one provider instance. Native booking stays disabled by default. Search/look/redirect and search/look/book permissions are different; having keys alone does not prove either live inventory or order creation access.
- Provider health reports configured (credentials present) rather than ready without an actual request. Only official 3.2 sandbox/production bases are allowed. Secrets go in backend environment or deployment secret storage, never frontend or git. Do not log request URLs with Sletat credentials.
- Booking's partner terms may restrict using their content in cross-platform price comparison; the hotel endpoint is standalone. Confirm current terms, caching, display rules and territory/market rights with the account manager before external launch.

Official:
- https://developers.booking.com/demand/docs/migration-guide/v3.2/accommodations/search
- https://developers.booking.com/demand/docs/migration-guide/v3.2/accommodations/availability
- https://developers.booking.com/demand/docs/accommodations/look-accommodation-details
- https://developers.booking.com/demand/docs/development-guide/application-flows/search-look-book

## Configure and verify locally

In `backend/.env` (copy `backend/.env.example` once, don't overwrite your existing secrets):

```dotenv
SLETAT_LOGIN=...
SLETAT_PASSWORD=...
SLETAT_ACTUALIZATION_ENABLED=false
SLETAT_PROBE_DESTINATION=Турция

BOOKING_API_BASE_URL=https://demandapi-sandbox.booking.com/3.2
BOOKING_API_KEY=...
BOOKING_AFFILIATE_ID=...
BOOKING_BOOKER_COUNTRY=ru
BOOKING_CURRENCY=EUR
BOOKING_CITY_MAP_JSON={"Amsterdam":-2140479,"Амстердам":-2140479}
BOOKING_NATIVE_BOOKING_ENABLED=false
```

Set the actual booker country; don't use another country to circumvent restrictions. The Amsterdam ID is an example from the Booking sandbox docs. Populate other IDs via Booking location dictionaries and confirm availability for your actual markets.

From backend:
```bash
pnpm install
pnpm test:provider-protocol
pnpm test:radar
pnpm providers:check
pnpm providers:check --live
pnpm dev
```
The default diagnostic does not hit external APIs. The explicit --live probe only searches/read details; providers may charge quota. It never places orders or changes payments. A zero-result search does not prove healthy inventory. Verify /api/hotels/search with future dates; inspect the returned offer and recheck /api/tours/{id}/price?provider=booking-com. Check Sletat details only on a newly found offer after approval.

Before enabling native booking: validate sandbox order preview (total and currency), payment policies, customer allocation, confirmation, timeout/idempotency and reconciliation via an approved sandbox account. Validate current Orders contract; the previous order workflow remains, not certified by this patch. Ensure redirect mode continues to operate while native booking is off.

## Provider roadmap
1. Sletat: maximize allowed package inventory/details and get a real response sample. Add one independent package source (Travelata or Level.Travel) after written API access confirmation; evaluate overlap and update frequency, landing/deep links versus real orders.
2. Hotel-only: RateHawk/Ostrovok B2B, subject to contract/certification, alongside Booking. Build a dedicated hotel UI and canonical hotel/property matching based on permitted independent content and verified IDs, not just name. 
3. Only after reliable results/checkouts: structured capability matrix, persisted shared offer references, provider-specific request budgets, monitored latency/error rates, exact total-currency and price breakdown, commercial attribution, and booking state machine/cancellation tests. No guessed endpoints or fake offers.
