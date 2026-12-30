ALTER TABLE radar_sletat_gate ADD COLUMN last_smart boolean NOT NULL DEFAULT false;

CREATE TABLE smart_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  criteria jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,criteria)
);
CREATE TABLE smart_jobs (
  search_id uuid NOT NULL REFERENCES smart_searches(id) ON DELETE CASCADE,
  country text NOT NULL,
  due_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  result text CHECK (result IN ('found','empty','error','partial')),
  token uuid,
  PRIMARY KEY(search_id,country)
);
CREATE INDEX smart_due ON smart_jobs(due_at);
CREATE TABLE smart_hits (
  search_id uuid NOT NULL REFERENCES smart_searches(id) ON DELETE CASCADE,
  fingerprint text NOT NULL,
  offer jsonb NOT NULL,
  found_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  PRIMARY KEY(search_id,fingerprint)
);
