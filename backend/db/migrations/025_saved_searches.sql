CREATE TABLE IF NOT EXISTS trove_saved_searches (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  params jsonb NOT NULL CHECK (jsonb_typeof(params)='object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS trove_saved_searches_owner ON trove_saved_searches(user_id,created_at DESC,id DESC);
