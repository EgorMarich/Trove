-- Independent, pseudonymous browser journeys. No account ID, IP, user agent,
-- offer IDs, full URLs or customer payloads are stored in this reporting layer.
CREATE TABLE IF NOT EXISTS conversion_journeys (
  id uuid PRIMARY KEY,
  source text NOT NULL CHECK (source ~ '^[a-z0-9_-]{1,64}$'),
  medium text CHECK (medium ~ '^[a-z0-9_-]{1,64}$'),
  campaign text CHECK (campaign ~ '^[a-z0-9_-]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  searched boolean NOT NULL DEFAULT false,
  viewed boolean NOT NULL DEFAULT false,
  compared boolean NOT NULL DEFAULT false,
  referred boolean NOT NULL DEFAULT false,
  viewed_after_search boolean NOT NULL DEFAULT false CHECK (NOT viewed_after_search OR (searched AND viewed)),
  compared_after_search_view boolean NOT NULL DEFAULT false CHECK (NOT compared_after_search_view OR (viewed_after_search AND compared)),
  referred_after_search_view boolean NOT NULL DEFAULT false CHECK (NOT referred_after_search_view OR (viewed_after_search AND referred)),
  referred_after_comparison boolean NOT NULL DEFAULT false CHECK (NOT referred_after_comparison OR (compared_after_search_view AND referred_after_search_view))
);
CREATE INDEX IF NOT EXISTS conversion_journeys_created_idx ON conversion_journeys (created_at DESC);
CREATE INDEX IF NOT EXISTS conversion_journeys_updated_idx ON conversion_journeys (updated_at);
-- Never infer a sale from a client event: this link requires a real commercial
-- click and existing commerce_sales remains the authority for order status.
CREATE TABLE IF NOT EXISTS conversion_journey_clicks (
  click_id text PRIMARY KEY REFERENCES commerce_clicks(id) ON DELETE CASCADE,
  journey_id uuid NOT NULL REFERENCES conversion_journeys(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS conversion_journey_clicks_journey_idx ON conversion_journey_clicks (journey_id);
