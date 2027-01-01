# Trove — Production Readiness (affiliate-only)

For an existing Dokploy server use the [Traefik and GHCR runbook](dokploy.md).

See the [launch audit and acceptance checklist](launch-audit.md) for the release decision, manual checks and rollback.

## Launch contract
- Public search is Sletat package tours. Hotel inventory remains isolated.
- A partner click is not a purchase. Real affiliate links may be enabled only after partner approval and tracking verification (see commerce-foundation.md).
- No own trip checkout or new real payment. Set PAYMENT_PROVIDER=disabled. YooKassa credentials are only needed for reconciliation of legitimate older payments; do not remove them while such transactions require recovery.
- Production signup and password-reset initiation are deliberately closed (HTTP 503 AUTH_CONTACT_DELIVERY_UNAVAILABLE) because verification delivery has not been implemented. Public search, comparison and partner links do not require registration. Provision the first admin using the existing admin:create script in a controlled environment. Do not expose the beta app publicly: beta retains demo verification codes and its ports bind to localhost.
- No customer data or credentials used in readiness tests.

## Start on Windows/Linux (local)
1. Copy deploy/.env.beta.example to deploy/.env.beta. Replace passwords and tokens with generated random URL-safe values. Configure actual Sletat credentials only locally.
2. From repo root: `docker compose --env-file deploy/.env.beta -f deploy/docker-compose.beta.yml up -d --build`.
3. Open http://localhost:3000; visit http://localhost:3001/api/ready. HTTP 200 requires Redis, the migration ledger covering all SQL files in the running build, and the expected core tables. HTTP 503 means not ready; inspect migration/backend/redis logs.
4. Run `pnpm beta:qa` against a disposable **local** beta stack. It creates a fixture account and verifies auth/CSRF/checkout guard; never run against a production database. Repeated QA attempts may hit registration rate limits.
5. If needed, run `pnpm --dir backend db:migrate` with a local backend .env. Do not run old shell SQL loops alongside the new runner.

## Migration upgrade
Local, Docker and CI use one Node runner with a session advisory lock and a transaction per migration + ledger insert. The first deployment of this runner accepts history recorded by the old Docker script (filename only); it does not claim checksum verification of those historical records. All newly applied migrations get SHA-256 checksums (normalized line endings), and changed or missing applied files halt before applying the next migration. Existing files must not be edited: add a new numbered migration.

The old local script did not write migration history. Back up the database and rehearse on a restored copy before first running the new runner against such a database; existing idempotent DDL is reconciled by replay of unrecorded files, not by fabricating a ledger. If a legacy migration fails, investigate the old schema before retrying; never drop tables or manually mark migrations applied without verification. Migrations must be transaction-compatible (no explicit BEGIN/COMMIT, CREATE INDEX CONCURRENTLY, VACUUM). Stop application replicas during migration if moving from the old runner.

## Deploy
Copy deploy/.env.production.example to deploy/.env.production, replace placeholders, set actual HTTPS domain/origin, and check the environment using deploy/preflight.sh and deploy/compose-preflight.sh. Use URL-safe secrets because Compose interpolates them into connection URIs. The private backend trusts Caddy's sanitized X-Forwarded-For, but direct/beta deployments do not trust forwarded IP headers. Do not publish production backend, Redis or PostgreSQL ports.

Frontend browser requests use exactly one /api prefix; Nitro server-side calls use NUXT_API_INTERNAL_BASE_URL=http://backend:3001. Forward only incoming cookies to the configured backend and return only the CSRF cookie during SSR. This configuration is necessary so admin/account SSR works inside Docker without calling localhost on the frontend container.

`docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml up -d --build`
`TROVE_BASE_URL=https://YOUR_DOMAIN sh deploy/smoke.sh`

The default smoke check only checks HTTP status. With TROVE_BASE_URL exported as the HTTPS origin (no trailing slash), run `sh deploy/smoke.sh --config` for the anonymous partner launch contract. With an approved partner and provider access, `SLETAT_PROBE_DESTINATION=Турция sh deploy/smoke.sh --live` also consumes a real search and reads one cached package. Use Node 22. This can record ordinary price observations and does not verify partner attribution.

Take and verify a backup before upgrading, check containers and logs, keep Sletat/affiliate actualization and workers disabled until tested. Existing live credentials are not used by CI.

## Automated readiness gate
GitHub Actions runs frozen-lockfile installs, backend typecheck/build, frontend build, unit and protocol suites, compose validation, disposable production image startup without Caddy, Chrome journeys with mocked API and intercepted partner navigation, migration twice, and a disposable PostgreSQL/Redis integration test (no real third-party requests). That integration test injects one fake cached Sletat offer and dummy partner links that are never opened. It verifies disabled partner config, unknown offer rejection, stored attribution, access control including suspension, sale idempotency and cross-partner mismatch, blocked booking/payment and Redis expiry repair.

Run local checks individually:
- `pnpm --dir backend test:migrations`
- `pnpm --dir backend test:production`
- `pnpm --dir backend test:commerce`
- `pnpm --dir frontend test:api`
- `pnpm --dir backend type-check && pnpm --dir backend build && pnpm --dir frontend build`

The DB integration requires explicit NODE_ENV=test, TROVE_DISPOSABLE_TEST_DB=true, DATABASE_URL and REDIS_URL pointing at disposable services and PAYMENT_PROVIDER=disabled, with migrations applied. It writes fixtures; do not use a shared or live DB. Older full mock-booking demo tests are intentionally not a public beta acceptance gate anymore.

## Remaining before launch
- Verify a full CI run and actual Docker startup, migration and backups on staging.
- Verify Sletat API availability, approved affiliate links and real attribution in partner reporting (without collecting a payment).
- Integrate verified email/SMS delivery before public registration/reset, configure production admin access and review privacy/legal disclosures.
- Complete live browser QA including mobile, CSRF/auth refresh, admin and direct tour links.
