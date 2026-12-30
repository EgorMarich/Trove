-- A shared gate across replicas, independent of Booking.com and foreground search.
CREATE TABLE radar_sletat_gate (
  singleton boolean PRIMARY KEY CHECK (singleton),
  available_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO radar_sletat_gate(singleton) VALUES(true);
ALTER TABLE radar_watches ADD COLUMN refresh_result text
  CHECK (refresh_result IN ('matched','missing','ambiguous','partial','error'));
CREATE INDEX radar_sletat_due ON radar_watches
  (next_check_at, last_observed_at)
  WHERE provider_id='sletat' AND mode='observed' AND status<>'expired';
