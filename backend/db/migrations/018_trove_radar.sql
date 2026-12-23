-- Radar watches are account-owned; prices and notifications survive backend restarts.
CREATE TABLE IF NOT EXISTS radar_watches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  provider_id TEXT NOT NULL CHECK (provider_id IN ('sletat','booking-com')),
  offer_id TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('observed','scheduled')),
  reference JSONB,
  currency TEXT NOT NULL CHECK (currency IN ('RUB','EUR','USD')),
  basis TEXT NOT NULL CHECK (basis IN ('full','offer','booking_display')),
  initial_price NUMERIC(14,2) NOT NULL CHECK (initial_price > 0),
  last_price NUMERIC(14,2) NOT NULL CHECK (last_price > 0),
  alert_anchor NUMERIC(14,2) NOT NULL CHECK (alert_anchor > 0),
  threshold INTEGER NOT NULL CHECK (threshold IN (1,5,10)),
  status TEXT NOT NULL DEFAULT 'tracking' CHECK (status IN ('tracking','unavailable','error','expired')),
  departure_on DATE NOT NULL,
  last_observed_at TIMESTAMPTZ NOT NULL,
  last_checked_at TIMESTAMPTZ,
  next_check_at TIMESTAMPTZ,
  lease_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS radar_watches_due_idx ON radar_watches(next_check_at) WHERE mode = 'scheduled' AND status <> 'expired';
CREATE INDEX IF NOT EXISTS radar_watches_fingerprint_idx ON radar_watches(fingerprint) WHERE mode = 'observed';
CREATE INDEX IF NOT EXISTS radar_watches_user_idx ON radar_watches(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS radar_price_points (
  id BIGSERIAL PRIMARY KEY,
  watch_id TEXT NOT NULL REFERENCES radar_watches(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  observed_at TIMESTAMPTZ NOT NULL,
  alert_from NUMERIC(14,2),
  read_at TIMESTAMPTZ,
  UNIQUE(watch_id, observed_at)
);
CREATE INDEX IF NOT EXISTS radar_price_points_watch_idx ON radar_price_points(watch_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS radar_price_points_unread_idx ON radar_price_points(watch_id) WHERE alert_from IS NOT NULL AND read_at IS NULL;
