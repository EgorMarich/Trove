CREATE TABLE IF NOT EXISTS email_confirmations (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  grant_id bigint NOT NULL REFERENCES notification_choices(id) ON DELETE CASCADE,
  confirm_hash text UNIQUE,
  revoke_hash text UNIQUE NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  confirmed_at timestamptz
);
