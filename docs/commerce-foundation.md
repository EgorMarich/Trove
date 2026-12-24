# Trove Commerce Foundation

Trove focuses on package-tour discovery and comparison. Sletat supplies search observations; it does not provide confirmed purchasing in our current integration. Travelata and Level.Travel are optional affiliate destinations, not integrated inventory or booking APIs. The project does not claim that a particular Sletat offer is available at those partners. Booking.com hotel offer redirects remain separate, using the provider's booking URL only.

## Configuration
1. Apply migrations, including `backend/db/migrations/019_commerce_foundation.sql`: in backend, `pnpm db:migrate`.
2. Obtain approval for the relevant package-tour partner program and generate a **generic tour-search** Travelpayouts short link in its own dashboard. Verify allowed traffic sources, attribution and order reporting, regional availability and required commercial/legal disclosures before enabling. Do not use customer data in UTM tags.
3. Set backend environment variables (also available in beta/production compose):
   - `COMMERCE_AFFILIATE_ENABLED=true` (default false)
   - `COMMERCE_TRAVELATA_LINK` and/or `COMMERCE_LEVEL_TRAVEL_LINK`: only verified `https://tp.st/<code>` links for the named partner. No example link is operational.
   - Keep existing Sletat API credentials in environment variables, never in frontend or Git.
4. Test real link attribution via the approved partner dashboard before public traffic. A random `trv_...` identifier is appended as `sub_id`. The UTM campaign is recorded locally; the partner receives no customer ID, email, phone or Trove session ID from this feature. No background redirect or impression counts as a click.
5. Use /admin/commerce (admin only). Select a period by click date; record confirmed, pending or rejected/cancelled orders **only from the partner report**. Order ID + partner is unique, and the same order cannot be reassigned to another click. Commission amounts are grouped by currency, not converted or treated as payouts. A transition from confirmed to rejected removes the commission from confirmed totals.

## Attribution
Use controlled campaign slugs, e.g. `?utm_source=telegram&utm_medium=social&utm_campaign=winter_2027`, with 1–64 letters/digits/hyphens/underscores. The most recent valid tagged source in the tab wins; untagged internal navigation retains it. Attribution is session-scoped; it cannot prove unique customers or cross-device conversions. Treat manually entered sales as subject to reconciliation. Never input personal information in campaign slugs or order references. Before launch, confirm retention periods and privacy policy; this implementation does not delete records automatically.

## Checkout safety
New real native booking previews, legacy booking creation and payment-intent creation fail closed with NATIVE_CHECKOUT_DISABLED. Only the explicit mock-a adapter with mock-payment in development/test can pass the backend guard, if the mock search adapter is registered. The public checkout page will redirect to details for any offer without a positive commerce contract. Existing paid transactions retain reconciliation/recovery paths; historical mock-payment cannot create real provider orders on confirm. No payment gateway or partner credentials were activated. Review pre-existing pending/paid payments separately; enabling the new code does not cancel/refund them.

## Verification
Run `pnpm test:commerce`, `pnpm type-check`, frontend build, DB migration and staging scenarios. Confirm partner list is empty with missing/invalid links; a valid configured link creates a tracked click only after deliberate interaction. Confirm invalid or unavailable offer yields a safe error, no click is written if migration/DB unavailable, and a mismatched partner/SubID cannot create or reassign a sale. Verify manager/editor cannot view or write commerce data, and checkout is blocked even with native booking flags set.

A click is a recorded redirect request, not proof the destination loaded. The native app has no automatic order API/postback/import yet; add authenticated ingestion and report reconciliation after program access is approved. This version does not automatically match equivalent offers, collect trip payments, or create real partner orders.
