CREATE TABLE IF NOT EXISTS telegram_radar_queue (
  point_id bigint PRIMARY KEY REFERENCES radar_price_points(id) ON DELETE CASCADE,
  grant_id bigint NOT NULL REFERENCES notification_choices(id) ON DELETE CASCADE,
  bot_id text NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','cancelled','failed','uncertain','sent')),
  attempts integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  message_id bigint
);
CREATE INDEX IF NOT EXISTS telegram_radar_due ON telegram_radar_queue(bot_id,due_at) WHERE state='pending';
CREATE INDEX IF NOT EXISTS telegram_radar_grant ON telegram_radar_queue(grant_id) WHERE state='pending';
