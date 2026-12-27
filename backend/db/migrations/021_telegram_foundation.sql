ALTER TABLE sessions ADD COLUMN IF NOT EXISTS auth_method TEXT NOT NULL DEFAULT 'password'
  CHECK (auth_method IN ('password', 'telegram'));

CREATE TABLE IF NOT EXISTS telegram_identities (
  bot_id TEXT NOT NULL,
  telegram_user_id TEXT NOT NULL,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bot_id, telegram_user_id)
);

CREATE TABLE IF NOT EXISTS telegram_init_proofs (
  bot_id TEXT NOT NULL,
  proof_digest TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bot_id, proof_digest)
);
CREATE INDEX IF NOT EXISTS telegram_init_proofs_expiry ON telegram_init_proofs(expires_at);

CREATE TABLE IF NOT EXISTS telegram_link_challenges (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_digest TEXT NOT NULL,
  code_digest TEXT NOT NULL UNIQUE,
  telegram_user_id TEXT,
  display_name TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS telegram_link_user ON telegram_link_challenges(user_id);
CREATE INDEX IF NOT EXISTS telegram_link_expiry ON telegram_link_challenges(expires_at);

CREATE TABLE IF NOT EXISTS telegram_contacts (
  bot_id TEXT NOT NULL,
  telegram_user_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  reachable BOOLEAN NOT NULL DEFAULT false,
  notifications_paused BOOLEAN NOT NULL DEFAULT true,
  last_update_id BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bot_id, telegram_user_id)
);
CREATE TABLE IF NOT EXISTS telegram_webhook_updates (
  bot_id TEXT NOT NULL,
  update_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bot_id, update_id)
);
CREATE TABLE IF NOT EXISTS telegram_outbox (
  bot_id TEXT NOT NULL,
  update_id BIGINT NOT NULL,
  chat_id TEXT NOT NULL,
  text TEXT NOT NULL,
  show_app BOOLEAN NOT NULL DEFAULT false,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','uncertain')),
  attempts INTEGER NOT NULL DEFAULT 0,
  send_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_until TIMESTAMPTZ,
  message_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (bot_id, update_id),
  FOREIGN KEY (bot_id, update_id) REFERENCES telegram_webhook_updates(bot_id, update_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS telegram_outbox_pending ON telegram_outbox(bot_id, state, send_at);
