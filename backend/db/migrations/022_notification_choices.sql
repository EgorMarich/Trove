CREATE TABLE IF NOT EXISTS notification_choices (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('priceEmail','priceTelegram','advertising','processing')),
  granted BOOLEAN NOT NULL,
  destination TEXT NOT NULL,
  source TEXT NOT NULL,
  version TEXT NOT NULL,
  wording TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS notification_choices_latest ON notification_choices(user_id,scope,purpose,id DESC);
