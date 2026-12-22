ALTER TABLE promotions ADD COLUMN IF NOT EXISTS mobile_image_url TEXT;
ALTER TABLE promotions ADD COLUMN IF NOT EXISTS presentation JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE homepage_blocks ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ;
ALTER TABLE homepage_blocks ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS homepage_banner_events (
  promotion_id TEXT NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  view_id TEXT NOT NULL,
  placement TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('impression','click')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (promotion_id, view_id, placement, event)
);
CREATE INDEX IF NOT EXISTS homepage_banner_events_created_idx ON homepage_banner_events(created_at);
