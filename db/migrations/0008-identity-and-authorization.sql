-- ===========================================================================
-- 0008 — Administrator identity, roles, permissions, sessions and audit
--
-- GP-07.4. Until now every administrator had every authority, because there was only one
-- administrator and no concept of a second. This migration replaces that with an explicit
-- authorization model, and it does so additively: the `admins` table keeps its id, name,
-- email, password_hash and created_at, and the existing owner keeps their row, their
-- password and their session.
--
-- The rules this schema makes structural rather than procedural:
--
--   * **Deny by default.** A permission exists only as a row in `role_permissions`. An
--     administrator with no role has no authority at all; there is no implicit grant and
--     no "superuser" flag that code could forget to check. The owner role is the one
--     exception, and it is explicit: `roles.is_owner`.
--   * **No owner lockout.** `admins.is_active` and the owner role assignment are both
--     guarded by triggers below, so the last active owner cannot be disabled, deleted or
--     stripped of the owner role — not by the application, not by a stray UPDATE, and not
--     by a mistake in a server action.
--   * **Sessions are revocable without a session table.** The existing cookie is a signed
--     stateless token whose payload is bound to a password-hash version. Adding
--     `session_epoch` lets any security-relevant change — a disabled account, a role
--     change, an explicit revocation — invalidate every existing cookie for that
--     administrator by bumping one integer, with no session store to keep consistent.
--   * **The audit trail is append-oriented and holds no secrets.** It records who did
--     what to which resource and how it ended. It does not copy customer records, message
--     bodies, passwords, tokens or attachments, and a trigger refuses an UPDATE or a
--     DELETE on it.
--
-- What this migration deliberately does NOT provide:
--
--   * No password column other than the existing hash, and no plaintext anywhere.
--   * No invitation token table. Credential provisioning is a controlled admin action
--     that sets a hash directly; an emailed invitation needs a verified mail path, which
--     is a GP-08 production gate.
--   * No customer or employee identity. These are administrators of this website only.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Roles
--
-- `key` is the stable identifier code refers to; `name` is editable copy. `is_owner`
-- marks the protected role, and the partial unique index below allows exactly one.
-- `is_system` marks the presets this migration ships: they may be renamed and their
-- permissions edited, but they cannot be deleted, so an installation can never end up
-- with no role to assign.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_roles (
  id          SERIAL      PRIMARY KEY,
  key         TEXT        NOT NULL UNIQUE,
  name        TEXT        NOT NULL,
  description TEXT        NOT NULL DEFAULT '',
  is_owner    BOOLEAN     NOT NULL DEFAULT FALSE,
  is_system   BOOLEAN     NOT NULL DEFAULT FALSE,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admin_roles_key_shape CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  CONSTRAINT admin_roles_name_present CHECK (length(btrim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_roles_single_owner ON admin_roles (is_owner) WHERE is_owner;

-- ---------------------------------------------------------------------------
-- 2. Permissions
--
-- One row per authority the application checks. The registry in
-- `src/lib/access/permissions.ts` is the source of truth for the list and is synchronised
-- into this table by the seed, so a permission the code does not know about cannot be
-- granted and a permission the code checks is always grantable.
--
-- `group_key` only groups the admin interface. `is_sensitive` marks the authorities whose
-- use is always written to the audit trail.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_permissions (
  key          TEXT        PRIMARY KEY,
  group_key    TEXT        NOT NULL,
  label        TEXT        NOT NULL,
  description  TEXT        NOT NULL DEFAULT '',
  is_sensitive BOOLEAN     NOT NULL DEFAULT FALSE,
  sort_order   INTEGER     NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admin_permissions_key_shape CHECK (key ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$')
);

CREATE TABLE IF NOT EXISTS admin_role_permissions (
  role_id       INTEGER     NOT NULL REFERENCES admin_roles (id) ON DELETE CASCADE,
  permission_key TEXT       NOT NULL REFERENCES admin_permissions (key) ON DELETE CASCADE,
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_key)
);

CREATE INDEX IF NOT EXISTS admin_role_permissions_permission
  ON admin_role_permissions (permission_key);

-- ---------------------------------------------------------------------------
-- 3. The administrator record, extended
--
-- Every column is additive and every one has a default that preserves the current
-- behaviour of the existing row: active, not locked, epoch 0.
--
-- `lead_scope` is the record-level dimension, kept deliberately separate from the
-- functional permissions above. "May open the leads workspace" and "may open *this*
-- lead" are different questions, and collapsing them is how an assignment quietly becomes
-- an administrative authority. See GP-07-IDENTITY-AND-ACCESS-CONTROL-SPEC.md.
-- ---------------------------------------------------------------------------
ALTER TABLE admins ADD COLUMN IF NOT EXISTS role_id          INTEGER REFERENCES admin_roles (id) ON DELETE RESTRICT;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS is_active        BOOLEAN     NOT NULL DEFAULT TRUE;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS session_epoch    INTEGER     NOT NULL DEFAULT 0;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS lead_scope       TEXT        NOT NULL DEFAULT 'assigned';
ALTER TABLE admins ADD COLUMN IF NOT EXISTS last_login_at    TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS password_set_at  TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS disabled_at      TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS disabled_reason  TEXT        NOT NULL DEFAULT '';
ALTER TABLE admins ADD COLUMN IF NOT EXISTS updated_at       TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_lead_scope_valid') THEN
    ALTER TABLE admins ADD CONSTRAINT admins_lead_scope_valid
      CHECK (lead_scope IN ('assigned', 'unassigned', 'all'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_email_shape') THEN
    ALTER TABLE admins ADD CONSTRAINT admins_email_shape
      CHECK (position('@' IN email) > 1 AND length(email) <= 254);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS admins_role ON admins (role_id);
CREATE INDEX IF NOT EXISTS admins_active ON admins (is_active);

-- ---------------------------------------------------------------------------
-- 4. The audit trail
--
-- Append-oriented: the trigger below refuses UPDATE and DELETE outright. Retention is a
-- deliberate, separate, bounded operation (`scripts/retention-cleanup.mjs`), not an
-- ambient DELETE permission.
--
-- `actor_id` is ON DELETE SET NULL with `actor_label` kept alongside it, so removing an
-- administrator does not erase the record of what they did, and the log still names them
-- without holding a foreign key that would block the deletion.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id             BIGSERIAL   PRIMARY KEY,
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id       INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  actor_label    TEXT        NOT NULL DEFAULT '',
  action         TEXT        NOT NULL,
  resource_type  TEXT        NOT NULL,
  resource_id    TEXT        NOT NULL DEFAULT '',
  outcome        TEXT        NOT NULL DEFAULT 'ok',
  summary        TEXT        NOT NULL DEFAULT '',
  CONSTRAINT admin_audit_action_shape CHECK (action ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$'),
  CONSTRAINT admin_audit_outcome_valid CHECK (outcome IN ('ok', 'denied', 'failed')),
  -- A bound rather than a free-text field. The summary is a sentence about what changed,
  -- not a place to serialise a record into.
  CONSTRAINT admin_audit_summary_bounded CHECK (length(summary) <= 1000),
  CONSTRAINT admin_audit_resource_bounded CHECK (length(resource_id) <= 120)
);

CREATE INDEX IF NOT EXISTS admin_audit_recent ON admin_audit_log (occurred_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_actor ON admin_audit_log (actor_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_resource ON admin_audit_log (resource_type, resource_id);

CREATE OR REPLACE FUNCTION admin_audit_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only: % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_audit_no_update ON admin_audit_log;
CREATE TRIGGER admin_audit_no_update
  BEFORE UPDATE ON admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION admin_audit_append_only();

-- DELETE is blocked for row-level callers but retention needs a way through, so the
-- retention script runs `SET LOCAL rb.retention = 'on'` inside its transaction. That is a
-- deliberate, named, auditable escape hatch rather than an open door.
CREATE OR REPLACE FUNCTION admin_audit_delete_guard() RETURNS trigger AS $$
BEGIN
  IF current_setting('rb.retention', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'admin_audit_log is append-only: DELETE needs the retention guard';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_audit_no_delete ON admin_audit_log;
CREATE TRIGGER admin_audit_no_delete
  BEFORE DELETE ON admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION admin_audit_delete_guard();

-- ---------------------------------------------------------------------------
-- 5. Owner protection, in the database
--
-- The application enforces this too, in `src/lib/access/guard.ts`. It is also here
-- because an authorization rule that lives only in application code is one `UPDATE`
-- away from being wrong, and locking the owner out of their own website is not a
-- recoverable mistake for someone without database access.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION admins_protect_last_owner() RETURNS trigger AS $$
DECLARE
  owner_role_id INTEGER;
  remaining     INTEGER;
BEGIN
  SELECT id INTO owner_role_id FROM admin_roles WHERE is_owner LIMIT 1;
  IF owner_role_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Was this row an active owner before the change?
  IF TG_OP = 'DELETE' THEN
    IF OLD.role_id IS DISTINCT FROM owner_role_id OR NOT OLD.is_active THEN
      RETURN OLD;
    END IF;
  ELSE
    IF OLD.role_id IS DISTINCT FROM owner_role_id OR NOT OLD.is_active THEN
      RETURN NEW;
    END IF;
    -- Still an active owner afterwards: nothing to protect against.
    IF NEW.role_id IS NOT DISTINCT FROM owner_role_id AND NEW.is_active THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT COUNT(*) INTO remaining
    FROM admins
   WHERE role_id = owner_role_id
     AND is_active
     AND id <> COALESCE(OLD.id, -1);

  IF remaining = 0 THEN
    RAISE EXCEPTION 'the last active owner cannot be disabled, deleted or moved out of the owner role';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admins_last_owner_guard ON admins;
CREATE TRIGGER admins_last_owner_guard
  BEFORE UPDATE OR DELETE ON admins
  FOR EACH ROW EXECUTE FUNCTION admins_protect_last_owner();

-- The owner role itself cannot be deleted or demoted while anyone holds it.
CREATE OR REPLACE FUNCTION admin_roles_protect_owner() RETURNS trigger AS $$
DECLARE
  holders INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT OLD.is_owner AND NOT OLD.is_system THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'a system or owner role cannot be deleted';
  END IF;
  IF OLD.is_owner AND NOT NEW.is_owner THEN
    SELECT COUNT(*) INTO holders FROM admins WHERE role_id = OLD.id AND is_active;
    IF holders > 0 THEN
      RAISE EXCEPTION 'the owner role cannot be demoted while % active administrator(s) hold it', holders;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_roles_owner_guard ON admin_roles;
CREATE TRIGGER admin_roles_owner_guard
  BEFORE UPDATE OR DELETE ON admin_roles
  FOR EACH ROW EXECUTE FUNCTION admin_roles_protect_owner();

-- ---------------------------------------------------------------------------
-- 6. The owner role, and the migration of the existing administrator into it
--
-- The preset roles are created here with no permissions; the seed grants them from the
-- code registry, which is the only place the permission list is written down. The owner
-- role needs no grants at all — `is_owner` is the grant.
--
-- The existing administrator is moved into the owner role by **id order**, not by name or
-- email. Trusting an email string here would mean an untrusted input could decide who the
-- owner is; the lowest existing id is a fact about this installation's history.
-- ---------------------------------------------------------------------------
INSERT INTO admin_roles (key, name, description, is_owner, is_system, sort_order) VALUES
  ('owner', 'Owner', 'Full authority over every capability, including users, roles, security and audit. Cannot be removed while it is the only owner.', TRUE, TRUE, 10),
  ('administrator', 'Administrator', 'Day-to-day administration of the website, CRM and marketing. No authority over users, roles or security configuration unless granted.', FALSE, TRUE, 20),
  ('content_manager', 'Content Manager', 'The website and its content: pages, services, media, SEO and publishing.', FALSE, TRUE, 30),
  ('crm_operator', 'CRM / Sales Operator', 'Leads, qualification, follow-ups and lead communication. Record access is limited by lead scope.', FALSE, TRUE, 40),
  ('marketing_operator', 'Marketing Operator', 'Marketing analytics, campaigns, attribution and consent reporting. Advertising configuration is granted separately.', FALSE, TRUE, 50),
  ('analyst', 'Analyst (read-only)', 'Reads dashboards and reports. Writes nothing.', FALSE, TRUE, 60)
ON CONFLICT (key) DO NOTHING;

UPDATE admins
   SET role_id = (SELECT id FROM admin_roles WHERE is_owner LIMIT 1),
       password_set_at = COALESCE(password_set_at, created_at),
       updated_at = now()
 WHERE role_id IS NULL
   AND id = (SELECT MIN(id) FROM admins);

-- Any other pre-existing administrator — there are none in this installation, but a
-- restored copy of another environment might have some — lands in Administrator rather
-- than silently inheriting owner authority.
UPDATE admins
   SET role_id = (SELECT id FROM admin_roles WHERE key = 'administrator'),
       updated_at = now()
 WHERE role_id IS NULL;
