-- ===========================================================================
-- 0009 — Communication records, email templates and in-app notifications
--
-- GP-07.3. The existing pieces stay exactly where they are and keep working:
--
--   * `lead_notifications` (0004) records the two automatic inquiry emails and their
--     delivery attempts. It is not replaced and not duplicated — the communication centre
--     reads it as one of its sources.
--   * `lead_activities` (0004) remains the lead timeline. A communication adds an entry
--     there as well, so the timeline still tells the whole story of a lead.
--
-- What is new is the part that did not exist: a record of communication the owner sends
-- or logs deliberately, the templates it is written from, and an operational inbox.
--
-- The honesty rules are in the schema, not only in the interface:
--
--   * `kind` separates what actually happened. 'manual_log' is somebody writing down that
--     they phoned a client. 'email' is this system handing a message to an SMTP server.
--     'contact_link' is an administrator clicking a WhatsApp or tel: link — which opens an
--     application and sends nothing. These can never be collapsed into one "sent" count.
--   * `delivery_status` describes the transport attempt and nothing beyond it.
--     'accepted' means an SMTP server accepted the message for delivery. There is no
--     'delivered' value, because this system cannot observe an inbox, and a column that
--     cannot be filled honestly should not exist.
--   * No message body is stored for an automatic notification, and the stored body of a
--     deliberate message is the rendered text the owner approved — never a customer
--     record copied in alongside it.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Email templates
--
-- Subject and body are stored per language. The body is **plain text with
-- {{placeholder}} markers only**: there is no HTML column and no expression syntax. The
-- renderer in `src/lib/comms/template.ts` substitutes from a fixed registry, escapes every
-- substituted value, and refuses a placeholder the registry does not define. That is why
-- there is no need for a sandbox here — there is nothing to execute.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS email_templates (
  key          TEXT        PRIMARY KEY,
  name         TEXT        NOT NULL,
  purpose      TEXT        NOT NULL,
  subject_bn   TEXT        NOT NULL DEFAULT '',
  subject_en   TEXT        NOT NULL DEFAULT '',
  body_bn      TEXT        NOT NULL DEFAULT '',
  body_en      TEXT        NOT NULL DEFAULT '',
  is_active    BOOLEAN     NOT NULL DEFAULT FALSE,
  is_system    BOOLEAN     NOT NULL DEFAULT FALSE,
  revision     INTEGER     NOT NULL DEFAULT 1,
  updated_by   INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT email_templates_key_shape CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  CONSTRAINT email_templates_purpose_valid CHECK (purpose IN (
    'inquiry_acknowledgement', 'internal_new_inquiry', 'follow_up', 'consultation_confirmation', 'general'
  )),
  -- Bounded so a template cannot become an arbitrary payload store.
  CONSTRAINT email_templates_bounded CHECK (
    length(subject_bn) <= 200 AND length(subject_en) <= 200
    AND length(body_bn) <= 20000 AND length(body_en) <= 20000
  )
);

-- Revision history. Append-oriented, written by the save action before it overwrites, so
-- the owner can see what a template said last week and who changed it.
CREATE TABLE IF NOT EXISTS email_template_revisions (
  id           BIGSERIAL   PRIMARY KEY,
  template_key TEXT        NOT NULL REFERENCES email_templates (key) ON DELETE CASCADE,
  revision     INTEGER     NOT NULL,
  subject_bn   TEXT        NOT NULL DEFAULT '',
  subject_en   TEXT        NOT NULL DEFAULT '',
  body_bn      TEXT        NOT NULL DEFAULT '',
  body_en      TEXT        NOT NULL DEFAULT '',
  changed_by   INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  changed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (template_key, revision)
);

-- ---------------------------------------------------------------------------
-- 2. Communication records
--
-- One row per communication event the owner's team caused. `inquiry_id` is nullable only
-- so a record survives the deletion of its lead; every row created by the application has
-- one.
--
-- `idempotency_key` is what stops a double-submitted send from going out twice. It is
-- unique where present, so the second attempt fails at the database rather than at a
-- check the application might skip.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lead_communications (
  id               BIGSERIAL   PRIMARY KEY,
  inquiry_id       INTEGER     REFERENCES inquiries (id) ON DELETE CASCADE,
  kind             TEXT        NOT NULL,
  channel          TEXT        NOT NULL,
  direction        TEXT        NOT NULL DEFAULT 'outbound',
  purpose          TEXT        NOT NULL DEFAULT 'general',
  template_key     TEXT        REFERENCES email_templates (key) ON DELETE SET NULL,
  subject          TEXT        NOT NULL DEFAULT '',
  body             TEXT        NOT NULL DEFAULT '',
  recipient        TEXT        NOT NULL DEFAULT '',
  locale           TEXT        NOT NULL DEFAULT 'en',
  delivery_status  TEXT        NOT NULL DEFAULT 'not_applicable',
  failure_category TEXT        NOT NULL DEFAULT '',
  failure_detail   TEXT        NOT NULL DEFAULT '',
  transport        TEXT        NOT NULL DEFAULT 'none',
  attempts         INTEGER     NOT NULL DEFAULT 0,
  idempotency_key  TEXT,
  actor_admin_id   INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  actor_label      TEXT        NOT NULL DEFAULT '',
  occurred_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- What actually happened, kept distinguishable forever.
  CONSTRAINT lead_comms_kind_valid CHECK (kind IN ('manual_log', 'email', 'contact_link')),
  CONSTRAINT lead_comms_channel_valid CHECK (channel IN ('email', 'phone', 'whatsapp', 'meeting', 'other')),
  CONSTRAINT lead_comms_direction_valid CHECK (direction IN ('outbound', 'inbound')),
  CONSTRAINT lead_comms_purpose_valid CHECK (purpose IN (
    'inquiry_acknowledgement', 'internal_new_inquiry', 'follow_up', 'consultation_confirmation', 'general'
  )),
  -- No 'delivered'. SMTP acceptance is the furthest this system can honestly observe.
  CONSTRAINT lead_comms_status_valid CHECK (delivery_status IN (
    'not_applicable', 'pending', 'accepted', 'failed', 'not_configured', 'no_recipient', 'suppressed'
  )),
  CONSTRAINT lead_comms_transport_valid CHECK (transport IN ('none', 'smtp', 'mock')),
  -- A clicked contact link sends nothing, so it can never carry a delivery status.
  CONSTRAINT lead_comms_link_has_no_delivery CHECK (
    kind <> 'contact_link' OR delivery_status = 'not_applicable'
  ),
  -- A manual log is a note about something a person did outside this system.
  CONSTRAINT lead_comms_manual_has_no_delivery CHECK (
    kind <> 'manual_log' OR delivery_status = 'not_applicable'
  ),
  CONSTRAINT lead_comms_bounded CHECK (
    length(subject) <= 300 AND length(body) <= 20000 AND length(recipient) <= 254
    AND length(failure_detail) <= 500
  ),
  CONSTRAINT lead_comms_locale_valid CHECK (locale IN ('bn', 'en'))
);

CREATE UNIQUE INDEX IF NOT EXISTS lead_communications_idempotency
  ON lead_communications (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS lead_communications_lead ON lead_communications (inquiry_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS lead_communications_recent ON lead_communications (occurred_at DESC);
CREATE INDEX IF NOT EXISTS lead_communications_status ON lead_communications (delivery_status);

-- ---------------------------------------------------------------------------
-- 3. In-app notifications
--
-- Operational alerts for administrators. `recipient_admin_id` NULL means "any
-- administrator with the permission this notification requires" — a broadcast to a role,
-- not to everybody: the read query filters by permission, so an operator never sees an
-- alert their role has no authority over.
--
-- Read state is per administrator, which is why it lives in its own table rather than as a
-- boolean on the notification: a broadcast read by one person is not read by another.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_notifications (
  id                 BIGSERIAL   PRIMARY KEY,
  kind               TEXT        NOT NULL,
  severity           TEXT        NOT NULL DEFAULT 'info',
  title              TEXT        NOT NULL,
  body               TEXT        NOT NULL DEFAULT '',
  link               TEXT        NOT NULL DEFAULT '',
  resource_type      TEXT        NOT NULL DEFAULT '',
  resource_id        TEXT        NOT NULL DEFAULT '',
  recipient_admin_id INTEGER     REFERENCES admins (id) ON DELETE CASCADE,
  required_permission TEXT       REFERENCES admin_permissions (key) ON DELETE SET NULL,
  dedupe_key         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admin_notifications_kind_valid CHECK (kind IN (
    'lead_created', 'lead_assigned', 'lead_stage_changed', 'follow_up_due', 'follow_up_overdue',
    'communication_failed', 'consent_policy_change', 'integration_change', 'security_alert', 'system'
  )),
  CONSTRAINT admin_notifications_severity_valid CHECK (severity IN ('info', 'warning', 'critical')),
  -- A link is an internal admin path or nothing at all. No external destination, and
  -- nothing that could carry a scheme.
  CONSTRAINT admin_notifications_link_internal CHECK (link = '' OR link ~ '^/admin(/[A-Za-z0-9/_-]*)?$'),
  CONSTRAINT admin_notifications_bounded CHECK (length(title) <= 200 AND length(body) <= 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_notifications_dedupe
  ON admin_notifications (dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS admin_notifications_recent ON admin_notifications (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_notifications_recipient
  ON admin_notifications (recipient_admin_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_notification_reads (
  notification_id BIGINT      NOT NULL REFERENCES admin_notifications (id) ON DELETE CASCADE,
  admin_id        INTEGER     NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
  read_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, admin_id)
);

CREATE INDEX IF NOT EXISTS admin_notification_reads_admin ON admin_notification_reads (admin_id);

-- ---------------------------------------------------------------------------
-- 4. The templates this release ships
--
-- Inactive by design. An inactive template changes nothing: the existing hard-coded
-- inquiry acknowledgement and internal notification in `src/lib/mail.ts` keep running
-- exactly as they do today until the owner activates a template deliberately.
-- ---------------------------------------------------------------------------
INSERT INTO email_templates (key, name, purpose, subject_en, body_en, subject_bn, body_bn, is_system, is_active) VALUES
  ('follow_up', 'Follow-up', 'follow_up',
   'Following up on your request {{ref_code}}',
   E'Dear {{lead_name}},\n\nI am following up on your request {{ref_code}} about {{service_title}}.\n\n{{message}}\n\nBest regards,\n{{sender_name}}\n{{business_name}}',
   'আপনার অনুরোধ {{ref_code}} প্রসঙ্গে',
   E'প্রিয় {{lead_name}},\n\n{{service_title}} সংক্রান্ত আপনার অনুরোধ {{ref_code}} নিয়ে যোগাযোগ করছি।\n\n{{message}}\n\nশুভেচ্ছান্তে,\n{{sender_name}}\n{{business_name}}',
   TRUE, FALSE),
  ('consultation_confirmation', 'Consultation confirmation', 'consultation_confirmation',
   'Your consultation about {{ref_code}}',
   E'Dear {{lead_name}},\n\nThis confirms our consultation about {{ref_code}}.\n\n{{message}}\n\nBest regards,\n{{sender_name}}\n{{business_name}}',
   'আপনার পরামর্শ সভা — {{ref_code}}',
   E'প্রিয় {{lead_name}},\n\n{{ref_code}} সংক্রান্ত আমাদের পরামর্শ সভা নিশ্চিত করা হলো।\n\n{{message}}\n\nশুভেচ্ছান্তে,\n{{sender_name}}\n{{business_name}}',
   TRUE, FALSE),
  ('general', 'General reply', 'general',
   'Regarding your request {{ref_code}}',
   E'Dear {{lead_name}},\n\n{{message}}\n\nBest regards,\n{{sender_name}}\n{{business_name}}',
   'আপনার অনুরোধ {{ref_code}} প্রসঙ্গে',
   E'প্রিয় {{lead_name}},\n\n{{message}}\n\nশুভেচ্ছান্তে,\n{{sender_name}}\n{{business_name}}',
   TRUE, FALSE)
ON CONFLICT (key) DO NOTHING;
