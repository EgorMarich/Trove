ALTER TABLE smart_hits ADD COLUMN first_batch uuid;
CREATE TABLE smart_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  search_id uuid NOT NULL REFERENCES smart_searches(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK(channel IN ('telegram','email')),
  destination text NOT NULL,
  wording text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  revoked_at timestamptz,
  confirm_hash text UNIQUE,
  revoke_hash text UNIQUE
);
CREATE UNIQUE INDEX smart_current ON smart_grants(search_id,channel) WHERE revoked_at IS NULL;
CREATE TABLE smart_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grant_id uuid NOT NULL REFERENCES smart_grants(id) ON DELETE CASCADE,
  batch uuid NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','failed','cancelled','uncertain')),
  created_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL DEFAULT now(),
  attempts int NOT NULL DEFAULT 0,
  revoke_hash text UNIQUE,
  UNIQUE(grant_id,batch)
);
CREATE INDEX smart_pending ON smart_deliveries(due_at) WHERE state='pending';
CREATE FUNCTION cancel_smart_deliveries() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE smart_deliveries SET state='cancelled' WHERE grant_id=NEW.id AND state='pending';
  RETURN NEW;
END $$;
CREATE TRIGGER smart_revoke AFTER UPDATE OF revoked_at ON smart_grants
FOR EACH ROW WHEN (NEW.revoked_at IS NOT NULL) EXECUTE FUNCTION cancel_smart_deliveries();
