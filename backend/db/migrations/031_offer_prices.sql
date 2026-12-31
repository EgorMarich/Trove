-- Anonymous supplier observations. No link to a user, search, watch or alert.
CREATE TABLE offer_prices (
  fingerprint text PRIMARY KEY,
  last_seen timestamptz NOT NULL,
  last_amount numeric(14,2) NOT NULL CHECK (last_amount > 0),
  points jsonb NOT NULL CHECK (jsonb_array_length(points) BETWEEN 1 AND 100)
);
