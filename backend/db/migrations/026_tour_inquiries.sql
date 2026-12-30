CREATE TABLE tour_inquiries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id text NOT NULL,
  snapshot jsonb NOT NULL,
  customer_name text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('phone','telegram')),
  contact text NOT NULL,
  note text NOT NULL,
  consent_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new','working','closed')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tour_inquiries_open ON tour_inquiries(offer_id,channel,contact) WHERE state <> 'closed';
CREATE INDEX tour_inquiries_created ON tour_inquiries(created_at);
