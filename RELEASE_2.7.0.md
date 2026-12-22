# Trove 2.7.0 — Visual Foundation

## Included

- Introduced shared motion timing/easing tokens and small reusable interaction utilities.
- Improved global CTA motion: consistent hover lift, pressed state, and faster feedback.
- Upgraded the shared `RootButton` with explicit button type, accessible loading state, keyboard focus styling, and pressed/hover feedback.
- Improved tour-card keyboard focus and press feedback.
- Added a subtle favorite-button pop animation when toggled.
- Added reduced-motion handling for the new interactions.
- Fixed an extra `>` after the `FeaturedTours` container on the homepage.

## Intentionally not included

- No new animation dependency: current interactions use CSS and respect reduced-motion preferences.
- No sticker-sheet integration yet. The supplied sheet should first be split into individual transparent assets so each sticker can be used responsively and accessibly.
- No changes to booking, payment, provider, or personalization business logic.

## Validation

- Source-level changes reviewed.
- Build validation is pending dependency installation in the target environment.
- Added the supplied sticker sheet to `frontend/public/images/brand/trove-sticker-sheet.webp` as the source asset for the upcoming banner/brand-graphics pass. It is not rendered as a single sprite sheet in the UI.
