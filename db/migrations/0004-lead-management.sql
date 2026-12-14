-- ===========================================================================
-- 0004 — Inquiries become leads
--
-- GP-05. The website already captured an inquiry, stored it safely, emailed the owner
-- and gave the visitor a reference code. What it could not do was anything afterwards:
-- there was one `status` column with three values, one free-text `admin_note`, and no
-- record of who owns a lead, what was said, when to follow up, or where it came from.
--
-- This migration extends that same table rather than adding a second one. A lead IS an
-- inquiry here — the ref code, the customer's details, the attachments and the history
-- all belong to one row, and splitting them would mean two pipelines to keep in step
-- and a join on every public submission. Everything below is additive: new columns with
-- defaults, four new tables, and one backfill that maps the old status onto the new
-- lifecycle without inventing an outcome.
--
-- What this migration deliberately does NOT do:
--
--   * It does not drop or rewrite `status`. That column is the only record of what the
--     owner had marked before today, it is read by the dashboard badge and by existing
--     tests, and a 3-value history cannot be reconstructed from an 11-stage one. It
--     stays, written from now on as a projection of `stage` by one function in
--     src/lib/crm/lifecycle.ts, so the two can never disagree.
--   * It does not infer qualification, attribution or conversion for existing rows.
--     An inquiry received before today has no campaign data because none was stored;
--     it is recorded as 'unknown' provenance, which is not the same as 'direct'.
--   * It stores no visitor identifier, no cross-session id and no raw IP as an identity.
--     `inquiries.ip_address` already exists, is used for rate limiting only, and is
--     untouched here.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Lead lifecycle, priority and ownership on the inquiry itself
--
-- These live on `inquiries` rather than in a side table because every list, filter,
-- board column and count reads them together with the customer's name: a side table
-- would mean a join for the one query that runs most often, and a row that could go
-- missing for a lead that does have a stage.
-- ---------------------------------------------------------------------------

ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS stage              TEXT        NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS stage_changed_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS priority           TEXT        NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS assigned_to        INTEGER     REFERENCES admins(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_contacted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS qualified_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS converted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_at          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_reason      TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS next_follow_up_at  TIMESTAMPTZ;

-- Qualification. The answers are a small fixed set of keys (see src/lib/crm/scoring.ts)
-- held as one JSONB object: they are read and written together, always for one lead, and
-- never queried individually, so eleven nullable columns would buy nothing. The score is
-- nullable on purpose — NULL means "not assessed", which is different from a score of 0.
ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS qualification       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS qualification_note  TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS score               SMALLINT,
  ADD COLUMN IF NOT EXISTS score_source        TEXT,
  ADD COLUMN IF NOT EXISTS score_override_note TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS qualified_by        INTEGER     REFERENCES admins(id) ON DELETE SET NULL;

-- What the visitor was asking for, and about which record. The title is snapshotted for
-- the same reason `service_title` already is: the owner may unpublish or delete the
-- product a lead came in about, and the lead must still say what it was about.
ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS intent         TEXT NOT NULL DEFAULT 'consultation',
  ADD COLUMN IF NOT EXISTS interest_type  TEXT,
  ADD COLUMN IF NOT EXISTS interest_id    INTEGER,
  ADD COLUMN IF NOT EXISTS interest_title TEXT NOT NULL DEFAULT '';

-- Where the lead came from, at lead level. Kept here (not only in lead_attribution)
-- because the list filters on it and the board shows it.
ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS source        TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS source_detail TEXT NOT NULL DEFAULT '';

-- Constraints, dropped first so this file is safe to re-run after an edit to a list.
ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_stage_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_stage_valid CHECK (stage IN (
  -- the approved workflow, in order
  'new', 'contacted', 'qualifying', 'qualified', 'proposal', 'negotiation', 'converted',
  -- additional outcomes
  'on_hold', 'lost', 'disqualified',
  -- migration artefact: a pre-GP-05 inquiry the owner had marked "completed", whose
  -- real outcome was never recorded. Not reachable from the UI; see §3 below.
  'closed_unspecified'
));

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_priority_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_priority_valid
  CHECK (priority IN ('low', 'normal', 'high', 'urgent'));

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_intent_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_intent_valid CHECK (intent IN (
  'consultation', 'service-inquiry', 'project-discussion', 'quotation',
  'product-inquiry', 'product-demo', 'similar-project', 'other'
));

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_interest_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_interest_valid CHECK (
  (interest_type IS NULL AND interest_id IS NULL)
  OR (interest_type IN ('service', 'product', 'project', 'case_study') AND interest_id > 0)
);

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_source_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_source_valid
  CHECK (source IN ('campaign', 'referral', 'direct', 'manual', 'unknown'));

-- A score is a percentage or it is absent. 0 is a real score, not a missing one.
ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_score_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_score_valid
  CHECK (score IS NULL OR (score >= 0 AND score <= 100));

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_score_source_valid;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_score_source_valid
  CHECK (score_source IS NULL OR score_source IN ('model', 'override'));

-- An override has to say why. Enforced here rather than only in the form, because the
-- reason is the entire audit value of an override.
ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_override_has_reason;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_override_has_reason
  CHECK (score_source <> 'override' OR length(btrim(score_override_note)) > 0);

ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_qualification_is_object;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_qualification_is_object
  CHECK (jsonb_typeof(qualification) = 'object');

-- Indexes for the queries the CRM actually runs: the board (stage), the queues
-- (assignment, follow-up date) and the campaign report.
CREATE INDEX IF NOT EXISTS inquiries_stage_idx        ON inquiries (stage, created_at DESC);
CREATE INDEX IF NOT EXISTS inquiries_assigned_idx     ON inquiries (assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS inquiries_unassigned_idx   ON inquiries (created_at DESC) WHERE assigned_to IS NULL;
CREATE INDEX IF NOT EXISTS inquiries_follow_up_idx    ON inquiries (next_follow_up_at) WHERE next_follow_up_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS inquiries_source_idx       ON inquiries (source);
CREATE INDEX IF NOT EXISTS inquiries_interest_idx     ON inquiries (interest_type, interest_id) WHERE interest_type IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Related records
-- ---------------------------------------------------------------------------

-- 2.1 Activity history.
--
-- Append-only by convention: the application inserts and never updates or deletes a row
-- here, so the timeline is what actually happened rather than what someone later decided
-- it should say. `is_system` separates an event the server recorded (a stage change) from
-- something an administrator typed (a note, or "I phoned them").
--
-- `detail` holds small structured facts — from and to stages, a task title, a delivery
-- status. It must never hold a credential, a full email body or anything personal that is
-- not already on the lead.
CREATE TABLE IF NOT EXISTS lead_activities (
  id             SERIAL PRIMARY KEY,
  inquiry_id     INTEGER     NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  type           TEXT        NOT NULL,
  actor_admin_id INTEGER     REFERENCES admins(id) ON DELETE SET NULL,
  actor_label    TEXT        NOT NULL DEFAULT '',
  is_system      BOOLEAN     NOT NULL DEFAULT TRUE,
  note           TEXT        NOT NULL DEFAULT '',
  detail         JSONB       NOT NULL DEFAULT '{}'::jsonb,
  -- Set for events that must happen at most once per lead, e.g. 'inquiry_received'.
  -- NULL for everything that may legitimately repeat, because a unique index ignores
  -- NULLs and so does not constrain them.
  dedupe_key     TEXT,
  occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE lead_activities DROP CONSTRAINT IF EXISTS lead_activities_type_valid;
ALTER TABLE lead_activities ADD CONSTRAINT lead_activities_type_valid CHECK (type IN (
  'inquiry_received', 'assigned', 'unassigned', 'stage_changed', 'priority_changed',
  'qualification_updated', 'note_added', 'task_created', 'task_rescheduled',
  'task_completed', 'task_cancelled', 'contact_attempt', 'customer_response',
  'quotation_discussed', 'converted', 'closed', 'reopened', 'notification'
));

ALTER TABLE lead_activities DROP CONSTRAINT IF EXISTS lead_activities_detail_is_object;
ALTER TABLE lead_activities ADD CONSTRAINT lead_activities_detail_is_object
  CHECK (jsonb_typeof(detail) = 'object');

CREATE INDEX IF NOT EXISTS lead_activities_lead_idx ON lead_activities (inquiry_id, occurred_at DESC, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS lead_activities_once_idx
  ON lead_activities (inquiry_id, type, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- 2.2 Follow-up tasks.
CREATE TABLE IF NOT EXISTS lead_tasks (
  id           SERIAL PRIMARY KEY,
  inquiry_id   INTEGER     NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  title        TEXT        NOT NULL,
  due_at       TIMESTAMPTZ NOT NULL,
  channel      TEXT        NOT NULL DEFAULT 'other',
  priority     TEXT        NOT NULL DEFAULT 'normal',
  note         TEXT        NOT NULL DEFAULT '',
  status       TEXT        NOT NULL DEFAULT 'pending',
  assigned_to  INTEGER     REFERENCES admins(id) ON DELETE SET NULL,
  created_by   INTEGER     REFERENCES admins(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  outcome      TEXT        NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE lead_tasks DROP CONSTRAINT IF EXISTS lead_tasks_status_valid;
ALTER TABLE lead_tasks ADD CONSTRAINT lead_tasks_status_valid
  CHECK (status IN ('pending', 'completed', 'cancelled'));

ALTER TABLE lead_tasks DROP CONSTRAINT IF EXISTS lead_tasks_channel_valid;
ALTER TABLE lead_tasks ADD CONSTRAINT lead_tasks_channel_valid
  CHECK (channel IN ('phone', 'whatsapp', 'email', 'telegram', 'meeting', 'other'));

ALTER TABLE lead_tasks DROP CONSTRAINT IF EXISTS lead_tasks_priority_valid;
ALTER TABLE lead_tasks ADD CONSTRAINT lead_tasks_priority_valid
  CHECK (priority IN ('low', 'normal', 'high', 'urgent'));

-- A completed task has a completion time; a pending one does not. This is what keeps
-- "completed today" honest.
ALTER TABLE lead_tasks DROP CONSTRAINT IF EXISTS lead_tasks_completion_consistent;
ALTER TABLE lead_tasks ADD CONSTRAINT lead_tasks_completion_consistent
  CHECK ((status = 'completed') = (completed_at IS NOT NULL));

ALTER TABLE lead_tasks DROP CONSTRAINT IF EXISTS lead_tasks_title_present;
ALTER TABLE lead_tasks ADD CONSTRAINT lead_tasks_title_present
  CHECK (length(btrim(title)) > 0);

CREATE INDEX IF NOT EXISTS lead_tasks_due_idx      ON lead_tasks (status, due_at);
CREATE INDEX IF NOT EXISTS lead_tasks_lead_idx     ON lead_tasks (inquiry_id, due_at);
CREATE INDEX IF NOT EXISTS lead_tasks_assigned_idx ON lead_tasks (assigned_to, status, due_at);

-- 2.3 Campaign attribution — one row per lead at most.
--
-- A separate table, keyed by the inquiry, because attribution is written once at capture
-- and then only read: keeping it out of `inquiries` keeps the row the CRM edits all day
-- narrow, and the absence of a row is itself the honest answer for every inquiry received
-- before GP-05.
--
-- `provenance` records HOW the source was determined, which is the part that is usually
-- lost. 'campaign' means the visitor arrived with UTM parameters. 'referrer' means only a
-- referring host was known. 'direct' means the page was opened with neither, which is a
-- real observation. 'unknown' means nothing was captured at all — the value every
-- pre-GP-05 lead gets, and never to be reported as direct traffic.
CREATE TABLE IF NOT EXISTS lead_attribution (
  inquiry_id    INTEGER     PRIMARY KEY REFERENCES inquiries(id) ON DELETE CASCADE,
  utm_source    TEXT        NOT NULL DEFAULT '',
  utm_medium    TEXT        NOT NULL DEFAULT '',
  utm_campaign  TEXT        NOT NULL DEFAULT '',
  utm_content   TEXT        NOT NULL DEFAULT '',
  utm_term      TEXT        NOT NULL DEFAULT '',
  referrer_host TEXT        NOT NULL DEFAULT '',
  landing_path  TEXT        NOT NULL DEFAULT '',
  submit_path   TEXT        NOT NULL DEFAULT '',
  provenance    TEXT        NOT NULL DEFAULT 'unknown',
  captured_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE lead_attribution DROP CONSTRAINT IF EXISTS lead_attribution_provenance_valid;
ALTER TABLE lead_attribution ADD CONSTRAINT lead_attribution_provenance_valid
  CHECK (provenance IN ('campaign', 'referrer', 'direct', 'manual', 'unknown'));

-- Length caps at the storage layer as well as in validation: these five values arrive
-- from the query string and are the most obviously attacker-controlled input in the
-- system.
ALTER TABLE lead_attribution DROP CONSTRAINT IF EXISTS lead_attribution_lengths;
ALTER TABLE lead_attribution ADD CONSTRAINT lead_attribution_lengths CHECK (
  length(utm_source) <= 150 AND length(utm_medium) <= 150 AND length(utm_campaign) <= 150
  AND length(utm_content) <= 150 AND length(utm_term) <= 150
  AND length(referrer_host) <= 253 AND length(landing_path) <= 300 AND length(submit_path) <= 300
);

CREATE INDEX IF NOT EXISTS lead_attribution_campaign_idx ON lead_attribution (utm_campaign) WHERE utm_campaign <> '';
CREATE INDEX IF NOT EXISTS lead_attribution_source_idx   ON lead_attribution (utm_source, utm_medium);

-- 2.4 Notification delivery records.
--
-- What was attempted, and what the SMTP server said about it. Deliberately minimal: the
-- recipient class rather than the address, no subject, no body. One row per lead per
-- notification type, so a retry updates rather than duplicating — which is also what
-- makes "the owner was notified" a fact rather than a guess.
CREATE TABLE IF NOT EXISTS lead_notifications (
  id               SERIAL PRIMARY KEY,
  inquiry_id       INTEGER     NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  type             TEXT        NOT NULL,
  channel          TEXT        NOT NULL DEFAULT 'email',
  status           TEXT        NOT NULL,
  failure_category TEXT        NOT NULL DEFAULT '',
  attempts         INTEGER     NOT NULL DEFAULT 1,
  attempted_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE lead_notifications DROP CONSTRAINT IF EXISTS lead_notifications_type_valid;
ALTER TABLE lead_notifications ADD CONSTRAINT lead_notifications_type_valid
  CHECK (type IN ('admin_notification', 'customer_acknowledgement'));

ALTER TABLE lead_notifications DROP CONSTRAINT IF EXISTS lead_notifications_channel_valid;
ALTER TABLE lead_notifications ADD CONSTRAINT lead_notifications_channel_valid
  CHECK (channel IN ('email'));

-- 'sent' means the SMTP server accepted the message. It does not mean it reached an
-- inbox, and nothing in this system can know that.
ALTER TABLE lead_notifications DROP CONSTRAINT IF EXISTS lead_notifications_status_valid;
ALTER TABLE lead_notifications ADD CONSTRAINT lead_notifications_status_valid
  CHECK (status IN ('sent', 'failed', 'not_configured', 'no_recipient'));

CREATE UNIQUE INDEX IF NOT EXISTS lead_notifications_once_idx ON lead_notifications (inquiry_id, type);

-- ---------------------------------------------------------------------------
-- 3. Backfill: the legacy status onto the new lifecycle
--
-- The old column had three values. The mapping below is the honest reading of each:
--
--   pending    → 'new'                 nobody has acted on it yet. Exact.
--   in_review  → 'qualifying'          the owner is looking at it. Exact enough: it is
--                                      the stage that means "being assessed", and it
--                                      claims no contact and no outcome.
--   completed  → 'closed_unspecified'  the owner had finished with it. This does NOT
--                                      mean won, and it does not mean lost — the old
--                                      schema could not express the difference, so this
--                                      stage says exactly that and asks the owner to
--                                      set the real outcome when they know it.
--
-- `converted_at`, `qualified_at`, `first_contacted_at` and every attribution field are
-- left NULL for these rows. The dates were never recorded and are not guessable, and a
-- conversion date invented here would corrupt every conversion metric built on it.
--
-- Guarded on `stage_changed_at IS NULL` so a re-run cannot move a lead the owner has
-- since progressed: once the CRM has touched a lead, that timestamp is set.
-- ---------------------------------------------------------------------------

UPDATE inquiries
   SET stage = CASE status
                 WHEN 'pending'   THEN 'new'
                 WHEN 'in_review' THEN 'qualifying'
                 WHEN 'completed' THEN 'closed_unspecified'
                 ELSE 'new'
               END
 WHERE stage_changed_at IS NULL
   AND stage = 'new';

-- Every pre-existing lead arrived before attribution was captured. One row each, stating
-- 'unknown' — so the campaign report can distinguish "we did not measure this" from
-- "this visitor came directly", which are not the same claim.
INSERT INTO lead_attribution (inquiry_id, provenance, captured_at)
SELECT i.id, 'unknown', i.created_at
  FROM inquiries i
 WHERE NOT EXISTS (SELECT 1 FROM lead_attribution a WHERE a.inquiry_id = i.id);

-- The one historical event that is certain: the inquiry arrived, and when.
-- `dedupe_key` makes this exactly once per lead however often the migration runs.
INSERT INTO lead_activities (inquiry_id, type, is_system, note, detail, dedupe_key, occurred_at)
SELECT i.id,
       'inquiry_received',
       TRUE,
       '',
       jsonb_build_object('ref_code', i.ref_code, 'backfilled', TRUE),
       'migration-0004',
       i.created_at
  FROM inquiries i
 WHERE NOT EXISTS (
         SELECT 1 FROM lead_activities a
          WHERE a.inquiry_id = i.id AND a.type = 'inquiry_received'
       );

-- A pre-existing `admin_note` is the owner's own writing and must not be lost when the
-- detail screen stops showing one big textarea. Copied into the timeline as a note, once,
-- and left in place on the row as well: a copy is additive, a move is not.
INSERT INTO lead_activities (inquiry_id, type, is_system, note, detail, dedupe_key, occurred_at)
SELECT i.id,
       'note_added',
       FALSE,
       i.admin_note,
       jsonb_build_object('migrated_from', 'inquiries.admin_note'),
       'migration-0004',
       COALESCE(i.updated_at, i.created_at)
  FROM inquiries i
 WHERE length(btrim(i.admin_note)) > 0
   AND NOT EXISTS (
         SELECT 1 FROM lead_activities a
          WHERE a.inquiry_id = i.id AND a.type = 'note_added' AND a.dedupe_key = 'migration-0004'
       );
