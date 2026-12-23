# Tour comparison (MVP)

- In the catalog or on an offer detail page, select up to three offers. The comparison is retained in the browser's local storage, independent of authentication and search filters.
- Open `/compare` to compare the selected offers. The table supports horizontal scrolling on smaller screens and showing differences only.
- Price highlighting is deliberately conservative: only complete package prices in the same normalized currency for the same known number of adults and no children are ranked. Ties are not highlighted. The package price per night is an average, not a room-only rate. Missing information is explicitly marked as such.
- `POST /api/comparisons` accepts `{ "ids": ["...", "..."] }` (2–3 unique offer IDs). The server resolves the offers from its provider cache; it does not trust client-supplied prices. A missing offer returns 409; repeat the search before sharing. In multi-instance deployments, offer resolution requires the provider cache to be available to the receiving instance.
- `GET /api/comparisons/:id` returns a public, read-only snapshot. The opaque UUID link is `/compare?share=<id>`. No login, booking/customer details, or provider booking URLs are stored in the snapshot.
- Shares use the existing `REDIS_URL` and a seven-day TTL. Redis eviction/restart without persistence may invalidate a link sooner. No SQL migration is needed. The local selection remains usable without Redis; share creation and reading require Redis.
- Snapshots do not update in real time. Once the live provider offer expires, its detail page may not be available even while the snapshot remains readable. Refresh price and availability before booking.
- Analytics: `comparison_added`, `comparison_opened`, `comparison_shared`, `comparison_share_opened`, `comparison_offer_clicked` via the existing analytics pipeline (anonymous events are logged; authenticated events are additionally stored if the database is enabled).

## Verification

Run `pnpm test:comparison` in both `frontend` and `backend`.

Manual smoke test (running frontend + backend, Redis configured, provider offers available):
1. Select two offers from search, select a third, attempt a fourth, then remove an offer.
2. Change filters/page, go to tour details and reload the page; confirm the selections survive.
3. Open comparison at desktop and mobile widths, switch "Только различия", remove and clear offers.
4. Share the selection and open the URL in a private window. Confirm the snapshot is identical to the share response and read-only; the local selection is separate. Try an invalid/expired URL and a missing source offer.
5. Disconnect Redis: verify local comparison still works and the share API fails with a clear error. Restore Redis.
6. Check analytics events in the application logs and (for authenticated users) configured event storage.
