-- ===========================================================================
-- 0011 — Shared rate limiting and operational configuration
--
-- GP-07.5. The existing limiter is a `Map` in one Node process
-- (`src/lib/rate-limit.ts`). That is honest for a single process and wrong for anything
-- else: two instances mean two independent allowances, and a restart clears the memory of
-- every attacker. This table makes the counter shared, which is what the deployment
-- architecture already has available — PostgreSQL — rather than adding Redis to a project
-- that does not otherwise need it.
--
-- Design notes that matter:
--
--   * **One row per bucket per window.** `window_start` is part of the key, so a window
--     rolls over by writing a new row rather than by resetting a counter, and two
--     concurrent requests at a boundary cannot both reset it.
--   * **The increment is one atomic statement.** `INSERT ... ON CONFLICT DO UPDATE ...
--     RETURNING count` both counts and reports under a row lock, so N concurrent
--     processes see N distinct values. No read-then-write race.
--   * **Bounded storage.** Expired rows are deleted by the same statement's companion
--     sweep and by the retention script. The table never needs to hold more than the
--     current window.
--   * **No IP address is stored as an identity.** The bucket key is a SHA-256 of the
--     scope plus the client identifier, truncated. It is a counter key, not a visitor
--     record, and it is unusable for marketing.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key   TEXT        NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  scope        TEXT        NOT NULL,
  count        INTEGER     NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bucket_key, window_start),
  CONSTRAINT rate_limit_count_positive CHECK (count >= 0),
  CONSTRAINT rate_limit_key_shape CHECK (bucket_key ~ '^[a-z0-9_]+:[a-f0-9]{16,64}$'),
  CONSTRAINT rate_limit_scope_shape CHECK (scope ~ '^[a-z][a-z0-9_]{1,40}$')
);

CREATE INDEX IF NOT EXISTS rate_limit_expiry ON rate_limit_buckets (expires_at);

-- ---------------------------------------------------------------------------
-- Retention policy registry
--
-- The policies that already exist in code and in the GP-06 cleanup script are recorded
-- here so the owner can see them in one place and so the retention tooling has one source
-- of truth. Recording a policy does **not** make it run: there is no scheduler in this
-- release, every cleanup is an explicit command, and `last_run_at` stays null until one is
-- actually run. A cleanup script that claims to be scheduled when nothing schedules it is
-- worse than no policy at all.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS retention_policies (
  key           TEXT        PRIMARY KEY,
  label         TEXT        NOT NULL,
  target        TEXT        NOT NULL,
  keep_days     INTEGER,
  rule          TEXT        NOT NULL DEFAULT '',
  is_enabled    BOOLEAN     NOT NULL DEFAULT FALSE,
  last_run_at   TIMESTAMPTZ,
  last_run_rows INTEGER,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT retention_keep_days_sane CHECK (keep_days IS NULL OR (keep_days >= 1 AND keep_days <= 3650)),
  CONSTRAINT retention_key_shape CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$')
);

INSERT INTO retention_policies (key, label, target, keep_days, rule) VALUES
  ('visitor_identifiers', 'Visitor identifiers', 'visitors', 400,
   'A visitor with no session newer than the window is removed, which removes its sessions and events by cascade.'),
  ('analytics_events', 'Analytics events', 'analytics_events', 400,
   'Events older than the window are removed. Session and visitor counts for closed periods are not recomputed afterwards.'),
  ('consent_records', 'Consent receipts', 'consent_records', 1825,
   'Superseded receipts older than the window are removed; the current receipt for a visitor is always kept, because it is the evidence of the decision in force.'),
  ('marketing_deliveries', 'Advertising delivery records', 'marketing_deliveries', 400,
   'Delivery records older than the window are removed.'),
  ('lead_communications', 'Communication records', 'lead_communications', 1095,
   'Communication records older than the window are removed unless their lead is still open.'),
  ('admin_audit_log', 'Administrative audit trail', 'admin_audit_log', 730,
   'Entries older than the window are removed. Requires the retention guard: the table refuses an ordinary DELETE.'),
  ('rate_limit_buckets', 'Rate-limit counters', 'rate_limit_buckets', 1,
   'Expired windows are removed. These rows hold no identity and are safe to delete at any time.'),
  ('unconverted_inquiries', 'Unconverted inquiries', 'inquiries', NULL,
   'No automatic policy. Inquiries are owner business records; deleting one is a deliberate act in the CRM, never a scheduled sweep.')
ON CONFLICT (key) DO NOTHING;
