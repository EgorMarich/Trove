# Search engine

- Search URLs accept repeated or comma-separated country IDs (up to five), meal codes and hotel stars, budget in RUB, review rating, duration, date window and sort order.
- Flexibility expands the departure-date window by 3 or 7 days. Sletat supports the currently configured two departure cities; children require age information and are rejected until that integration is implemented.
- Each available, compatible provider is queried once per country, in parallel. Booking.com accommodation-only offers are not mixed into flight-package searches. The first response from each provider is normalized, filtered, deduplicated by offer, then grouped by hotel/provider/currency and sorted.
- The first response returns a random Trove `searchId`. Later pages send the same query, limit and searchId, and use a bounded in-process snapshot (5-minute TTL, 30 sessions). A missing/expired snapshot or changed filters returns HTTP 409; the UI restarts the search on retry. Provider pagination beyond the initial batch is intentionally not implemented; `limited` indicates a provider reported more results.
- Provider status reports distinct responding providers and partial country failures. Foreign-currency prices are not compared to the RUB budget.
- Snapshots do not survive restarts and are not shared across instances. Distributed deployment will need Redis-backed sessions before horizontal scaling.

Tests: `pnpm --dir backend test:search`. Fixtures do not contact any real provider.
