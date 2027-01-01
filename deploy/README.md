# Trove production deployment

For Dokploy and prebuilt GHCR images use the [Dokploy runbook](../docs/dokploy.md). The steps below cover standalone Caddy deployments.

## 1. Prepare environment

Copy `deploy/.env.production.example` to `deploy/.env.production` and replace every `CHANGE_ME` value with real secrets.

Production requires:

- HTTPS domain in `TROVE_DOMAIN` / `TROVE_ORIGIN`.
- PostgreSQL and Redis passwords that are not placeholders.
- `PAYMENT_PROVIDER=disabled` for the affiliate-only launch. YooKassa credentials are unnecessary unless reconciling existing valid transactions.
- `NUXT_PUBLIC_USE_DEMO_FALLBACK=false`.
- `OPS_METRICS_TOKEN` as a random secret.
- Keep `BOOKING_NATIVE_BOOKING_ENABLED=false`. Sletat and affiliate links are configured independently.
- Public registration and password reset stay closed until a real verification delivery channel is implemented. Existing accounts and admin login continue to work.

## 2. Run preflight

From the repository root:

```sh
set -a
. ./deploy/.env.production
set +a
sh deploy/preflight.sh
sh deploy/compose-preflight.sh
```

`compose-preflight.sh` validates the rendered Docker Compose configuration without starting services.

## 3. Start the stack

```sh
docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml up -d --build
```

The startup order is:

```text
PostgreSQL + Redis
      ↓
Migration job
      ↓
Backend
      ↓
Frontend
      ↓
Caddy / HTTPS
```

Database migrations are executed by the one-shot `migrate` service using the same runner as `pnpm --dir backend db:migrate`. Applied versions are stored in `schema_migrations` with checksums for new records, and each migration and its version record commit atomically. Back up existing databases first; see `docs/production-readiness.md`.

## 4. Smoke test

```sh
TROVE_BASE_URL=https://your-domain.example sh deploy/smoke.sh
```

The smoke test verifies the public frontend, readiness, API health, providers, provider health, robots and sitemap.

## 5. Backups

Create a PostgreSQL custom-format backup:

```sh
POSTGRES_CONTAINER=trove-postgres-1 \
POSTGRES_USER=trove \
POSTGRES_DB=trove \
BACKUP_DIR=./backups \
./scripts/backup-postgres.sh
```

Verify the archive before treating it as a usable backup:

```sh
BACKUP_FILE=./backups/trove-....dump ./scripts/verify-backup.sh
```

Restore only during a controlled maintenance window:

```sh
POSTGRES_CONTAINER=trove-postgres-1 \
POSTGRES_USER=trove \
POSTGRES_DB=trove \
BACKUP_FILE=./backups/trove-....dump \
./scripts/restore-postgres.sh
```

## 6. Real payment/provider rollout

Keep Booking.com native booking disabled until the partner credentials, product access and required booking flow have been verified in the appropriate provider environment.

Do not activate native checkout: the commerce policy rejects new real intents. Keep YooKassa credentials only if an existing legitimate transaction needs reconciliation; a redirect is never treated as payment proof.

## 7. Operational checks

Backend readiness:

```text
GET /api/ready
```

Protected metrics:

```text
GET /api/ops/metrics
X-Ops-Token: <OPS_METRICS_TOKEN>
```

The reconciliation worker should remain enabled in production so unresolved payment/provider states are revisited automatically.

## 8. Rollout order

Use this order for a real beta:

1. Run preflight.
2. Validate Compose configuration.
3. Start PostgreSQL and Redis.
4. Let the migration job finish successfully.
5. Start backend/frontend/Caddy.
6. Run smoke checks.
7. Test registration/login and a complete mock/local journey in a non-production environment.
8. Configure real YooKassa credentials and verify a real payment in the appropriate test/production setup.
9. Configure Booking.com partner access and provider credentials only after access is confirmed.
10. Monitor readiness, payment reconciliation and provider reconciliation before opening traffic broadly.

## Beta Quality Gate

After `beta:up`, run the high-risk HTTP QA suite:

```bash
pnpm beta:qa
```

It verifies CSRF enforcement, booking idempotency, payment failure/retry, duplicate webhook handling, provider confirmation/recovery, cancellation boundaries, cross-user isolation, input validation, and security headers.
