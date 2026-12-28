# Notification choices (migration 022)

Delivery is off. Apply migrations before deploying the API and front end together.
The registration checkbox is SMS only. Legacy email flags are not permission to send.
The wording in choices.ts is provisional. Supply operator details, review the texts and
bump the version before collecting production consent. Never migrate a grant across
wording versions or addresses. Confirm ownership again for double opt-in before delivery.

After adding a watch, users can set price channels per watch and separately choose
account-wide marketing. Edit price choices in Radar and both email consents in
Account → Communications. Unchecking advertising withdraws both permissions.
The client sends only changed values. Reload after a conflict (409).

Before implementing delivery, check the latest event by id for each purpose and scope,
the matching destination and version, live verified address or reachable linked bot,
active watch ownership and the Telegram pause flag again immediately before sending.
Do not filter for grants before selecting the latest event. /stop revokes Telegram
choices across watches. Do not reuse the command-response outbox for campaigns.
Add cancellation of pending deliveries and a signed unsubscribe link before launch.
Deleting a watch ends eligibility even though the audit history remains.

CI exercises consent, revocation and /stop in the disposable Telegram integration DB.
