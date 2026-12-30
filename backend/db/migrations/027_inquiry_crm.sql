ALTER TABLE tour_inquiries
  ADD COLUMN revision integer NOT NULL DEFAULT 0,
  ADD COLUMN owner_id text REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN agency text,
  ADD COLUMN outcome text CHECK (outcome IN ('sold','lost')),
  ADD COLUMN reason text,
  ADD COLUMN currency text CHECK (currency IN ('RUB','USD','EUR')),
  ADD COLUMN sale numeric(14,2),
  ADD COLUMN commission numeric(14,2),
  ADD CONSTRAINT inquiry_resolution CHECK (
    (outcome IS NULL AND reason IS NULL AND sale IS NULL AND commission IS NULL AND currency IS NULL)
    OR (state='closed' AND outcome IS NOT NULL AND (
      (outcome='lost' AND reason IS NOT NULL AND sale IS NULL AND commission IS NULL AND currency IS NULL)
      OR (outcome='sold' AND reason IS NULL AND currency IS NOT NULL AND sale IS NOT NULL
          AND sale > 0 AND commission IS NOT NULL AND commission BETWEEN 0 AND sale)
    ))
  );

CREATE TABLE inquiry_events (
  inquiry_id bigint NOT NULL REFERENCES tour_inquiries(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  changes jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(inquiry_id,revision)
);
CREATE INDEX inquiry_state_id ON tour_inquiries(state,id DESC);
