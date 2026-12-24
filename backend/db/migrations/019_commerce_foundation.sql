-- Anonymous outbound referral events, not bookings or payments.
CREATE TABLE IF NOT EXISTS commerce_clicks (
  id text PRIMARY KEY CHECK (id ~ '^trv_[a-f0-9]{32}$'),
  partner_id text NOT NULL CHECK (partner_id IN ('travelata', 'level-travel')),
  offer_source text NOT NULL CHECK (offer_source = 'sletat'),
  offer_id text NOT NULL CHECK (length(offer_id) BETWEEN 1 AND 256),
  source text NOT NULL CHECK (source ~ '^[a-z0-9_-]{1,64}$'),
  medium text CHECK (medium ~ '^[a-z0-9_-]{1,64}$'),
  campaign text CHECK (campaign ~ '^[a-z0-9_-]{1,64}$'),
  content text CHECK (content ~ '^[a-z0-9_-]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, partner_id)
);
CREATE INDEX IF NOT EXISTS commerce_clicks_created_idx ON commerce_clicks (created_at DESC);
CREATE TABLE IF NOT EXISTS commerce_sales (
  partner_id text NOT NULL,
  order_id text NOT NULL CHECK (length(order_id) BETWEEN 1 AND 100),
  click_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'confirmed', 'rejected')),
  currency text NOT NULL CHECK (currency IN ('RUB', 'USD', 'EUR')),
  commission numeric(12,2) NOT NULL CHECK (commission >= 0),
  reported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (partner_id, order_id),
  FOREIGN KEY (click_id, partner_id) REFERENCES commerce_clicks (id, partner_id)
);
CREATE INDEX IF NOT EXISTS commerce_sales_click_idx ON commerce_sales (click_id);
