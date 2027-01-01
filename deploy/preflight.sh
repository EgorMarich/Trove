#!/usr/bin/env sh
set -eu

: "${TROVE_DOMAIN:?TROVE_DOMAIN is required}"
: "${TROVE_ORIGIN:?TROVE_ORIGIN is required}"
: "${NUXT_PUBLIC_SITE_URL:?NUXT_PUBLIC_SITE_URL is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
: "${REDIS_PASSWORD:?REDIS_PASSWORD is required}"
: "${PAYMENT_PROVIDER:=disabled}"
: "${OPS_METRICS_TOKEN:?OPS_METRICS_TOKEN is required}"

case "$TROVE_ORIGIN" in
  https://*) ;;
  *) echo "ERROR: TROVE_ORIGIN must use HTTPS" >&2; exit 1 ;;
esac
case "$NUXT_PUBLIC_SITE_URL" in
  https://*) ;;
  *) echo "ERROR: NUXT_PUBLIC_SITE_URL must use HTTPS" >&2; exit 1 ;;
esac

case "$POSTGRES_PASSWORD$REDIS_PASSWORD" in
  *[!a-zA-Z0-9_-]*) echo "ERROR: use URL-safe PostgreSQL and Redis passwords (e.g. random hex)" >&2; exit 1 ;;
esac
if [ "${#OPS_METRICS_TOKEN}" -lt 24 ]; then
  echo "ERROR: use an operations metrics token at least 24 characters long" >&2; exit 1
fi
case "$POSTGRES_PASSWORD" in
  CHANGE_ME*|password|postgres) echo "ERROR: replace the PostgreSQL placeholder/password" >&2; exit 1 ;;
esac
case "$REDIS_PASSWORD" in
  CHANGE_ME*|password|redis) echo "ERROR: replace the Redis placeholder/password" >&2; exit 1 ;;
esac
case "$OPS_METRICS_TOKEN" in
  CHANGE_ME*|token) echo "ERROR: replace the operations metrics token" >&2; exit 1 ;;
esac

if [ "$TROVE_ORIGIN" != "https://$TROVE_DOMAIN" ] || [ "$TROVE_ORIGIN" != "$NUXT_PUBLIC_SITE_URL" ]; then
  echo "ERROR: TROVE_ORIGIN and NUXT_PUBLIC_SITE_URL must match" >&2
  exit 1
fi

case "$PAYMENT_PROVIDER" in
  disabled) ;;
  mock-payment)
    echo "ERROR: mock-payment cannot be used for production" >&2
    exit 1
    ;;
  yookassa)
    : "${YOOKASSA_API_URL:=https://api.yookassa.ru/v3}"
    : "${YOOKASSA_SHOP_ID:?YOOKASSA_SHOP_ID is required}"
    : "${YOOKASSA_SECRET_KEY:?YOOKASSA_SECRET_KEY is required}"
    : "${PAYMENT_RETURN_URL:?PAYMENT_RETURN_URL is required}"
    case "$PAYMENT_RETURN_URL" in https://*) ;; *) echo "ERROR: PAYMENT_RETURN_URL must use HTTPS" >&2; exit 1 ;; esac
    ;;
  *)
    echo "ERROR: unsupported PAYMENT_PROVIDER=$PAYMENT_PROVIDER" >&2
    exit 1
    ;;
esac

if [ "${BOOKING_NATIVE_BOOKING_ENABLED:-false}" = "true" ]; then
  echo "ERROR: native booking must remain disabled during affiliate-only launch" >&2
  exit 1
fi

if [ "${NUXT_PUBLIC_USE_DEMO_FALLBACK:-false}" != "false" ]; then
  echo "ERROR: NUXT_PUBLIC_USE_DEMO_FALLBACK must be false in production" >&2
  exit 1
fi

# Reject contradictory feature settings without printing credentials.
if [ "${RADAR_SLETAT_ENABLED:-false}" = true ] || [ "${RADAR_SMART_ENABLED:-false}" = true ] || [ "${SLETAT_ACTUALIZATION_ENABLED:-false}" = true ] || [ "${COMMERCE_AFFILIATE_ENABLED:-false}" = true ]; then
  : "${SLETAT_LOGIN:?SLETAT_LOGIN is required for package features}"
  : "${SLETAT_PASSWORD:?SLETAT_PASSWORD is required for package features}"
fi
if [ "${COMMERCE_AFFILIATE_ENABLED:-false}" = true ]; then
  [ -n "${COMMERCE_TRAVELATA_LINK:-}${COMMERCE_LEVEL_TRAVEL_LINK:-}" ] || { echo "ERROR: configure at least one approved partner" >&2; exit 1; }
  for link in "${COMMERCE_TRAVELATA_LINK:-}" "${COMMERCE_LEVEL_TRAVEL_LINK:-}"; do
    [ -z "$link" ] && continue
    printf '%s' "$link" | grep -Eq '^https://tp[.]st/[A-Za-z0-9_-]{3,80}([?][^#[:space:]]*)?$' || { echo "ERROR: invalid partner link" >&2; exit 1; }
  done
fi
if [ "${TELEGRAM_RADAR_ENABLED:-false}" = true ] || [ "${SMART_TELEGRAM_ENABLED:-false}" = true ]; then
  [ "${TELEGRAM_ENABLED:-false}" = true ] || { echo "ERROR: Telegram alerts require TELEGRAM_ENABLED" >&2; exit 1; }
fi
if [ "${TELEGRAM_ENABLED:-false}" = true ]; then
  : "${TELEGRAM_BOT_TOKEN:?missing TELEGRAM_BOT_TOKEN}"
  : "${TELEGRAM_BOT_USERNAME:?missing TELEGRAM_BOT_USERNAME}"
  : "${TELEGRAM_WEBHOOK_SECRET:?missing TELEGRAM_WEBHOOK_SECRET}"
fi
if [ "${SMART_TELEGRAM_ENABLED:-false}" = true ] || [ "${SMART_EMAIL_ENABLED:-false}" = true ]; then
  [ "${RADAR_SMART_ENABLED:-false}" = true ] || { echo "ERROR: search alerts require RADAR_SMART_ENABLED" >&2; exit 1; }
fi
if [ "${SMART_EMAIL_ENABLED:-false}" = true ]; then
  [ "${TROVE_MAIL_MODE:-off}" = resend ] || { echo "ERROR: SMART_EMAIL_ENABLED needs production delivery" >&2; exit 1; }
  : "${TROVE_MAIL_FROM:?missing TROVE_MAIL_FROM}"
  : "${RESEND_API_KEY:?missing RESEND_API_KEY}"
fi
echo "Production preflight OK for ${TROVE_DOMAIN}"
