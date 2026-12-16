-- ===========================================================================
-- 0005 — Consent and privacy foundation
--
-- GP-06.1. Nothing optional may be collected about a visitor until that visitor has
-- said it may be. This migration stores the permission itself, and nothing else: it
-- creates no visitor identifier, no session and no event. Those come in 0006, and they
-- are only reachable through the permission recorded here.
--
-- Three categories, fixed in code and named here only in CHECK constraints:
--
--   strictly_necessary — always on. The session cookie, the CSRF defences, the rate
--                        limiter and the consent receipt itself. Never asked about,
--                        because the site cannot be served without them.
--   analytics          — first-party visitor and session measurement. Default denied.
--   marketing          — advertising platform tags and server-side conversion delivery.
--                        Default denied.
--
-- The defaults live in the CHECK constraints and the column defaults below, not only in
-- application code, so a row written by any path starts denied.
--
-- What this migration deliberately does NOT do:
--
--   * It does not create a tracking identifier. `consent_records.receipt_id` is a random
--     opaque value whose only purpose is to let the browser find its own decision again
--     and let the owner look one up if a visitor asks. It is written for an acceptance
--     and for a rejection alike, so remembering "no" costs the visitor nothing — and it
--     is never joined to an event, because events carry a visitor id that only exists
--     when analytics permission does.
--   * It stores no IP address, no user agent, no name, no email and no screen
--     dimensions on a consent record. A consent receipt needs to establish what was
--     decided, when, against which policy version, and by what interaction. Everything
--     else would be collecting personal information in order to record a refusal to be
--     tracked.
--   * It does not record consent for anybody retroactively. There is no backfill. Every
--     visitor who has used the site so far has no row here, which is the honest state:
--     unresolved, and therefore no optional collection.
--   * It grants no privileges and changes no existing table.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Policy versions
--
-- A consent decision means nothing without the text it was given against. When the
-- disclosures change materially the owner publishes a new version, and every decision
-- taken against an older one is stale: the interface asks again, and the old record
-- stays exactly as it was rather than being silently re-interpreted.
--
-- The bilingual copy lives here rather than in the page source because the owner has to
-- be able to correct it, and because a record pointing at a version whose wording has
-- been edited in a code deploy would prove nothing.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS consent_policies (
  id                SERIAL PRIMARY KEY,
  version           TEXT        NOT NULL UNIQUE,
  effective_from    TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_current        BOOLEAN     NOT NULL DEFAULT FALSE,
  -- Banner copy.
  headline_bn       TEXT        NOT NULL DEFAULT '',
  headline_en       TEXT        NOT NULL DEFAULT '',
  body_bn           TEXT        NOT NULL DEFAULT '',
  body_en           TEXT        NOT NULL DEFAULT '',
  -- Per-category explanations, keyed by category name. Read and written together, always
  -- for one policy, never queried individually.
  categories        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  -- Where "read the full policy" goes. A site-relative path, validated in application code.
  privacy_path      TEXT        NOT NULL DEFAULT '/privacy',
  cookie_path       TEXT        NOT NULL DEFAULT '/cookies',
  change_summary_bn TEXT        NOT NULL DEFAULT '',
  change_summary_en TEXT        NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE consent_policies DROP CONSTRAINT IF EXISTS consent_policies_lengths;
ALTER TABLE consent_policies ADD CONSTRAINT consent_policies_lengths CHECK (
  length(version) BETWEEN 1 AND 40
  AND length(headline_bn) <= 200 AND length(headline_en) <= 200
  AND length(body_bn) <= 2000 AND length(body_en) <= 2000
  AND length(privacy_path) <= 200 AND length(cookie_path) <= 200
);

-- A path, not a URL. An admin-editable destination that could be made absolute is an
-- open-redirect surface, and these two are rendered as links on every page.
ALTER TABLE consent_policies DROP CONSTRAINT IF EXISTS consent_policies_paths_relative;
ALTER TABLE consent_policies ADD CONSTRAINT consent_policies_paths_relative CHECK (
  privacy_path LIKE '/%' AND privacy_path NOT LIKE '//%'
  AND cookie_path LIKE '/%' AND cookie_path NOT LIKE '//%'
);

ALTER TABLE consent_policies DROP CONSTRAINT IF EXISTS consent_policies_categories_object;
ALTER TABLE consent_policies ADD CONSTRAINT consent_policies_categories_object
  CHECK (jsonb_typeof(categories) = 'object');

-- Exactly one current version, enforced by the database rather than by the save handler.
CREATE UNIQUE INDEX IF NOT EXISTS consent_policies_one_current_idx
  ON consent_policies ((is_current)) WHERE is_current;

-- ---------------------------------------------------------------------------
-- 2. Consent records
--
-- One row per decision, not per visitor: a later change of mind is a new row, so the
-- history of what was permitted when survives. `superseded_at` is set on the previous
-- row when a newer decision arrives, which makes "what is in force now" a single indexed
-- lookup and keeps withdrawal auditable.
--
-- `receipt_id` is a random opaque token held in a strictly-necessary cookie. It is not a
-- visitor identity: it is not written into any event, it is not joined to sessions, and
-- it carries nothing about the person. Its one job is to find this row again.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS consent_records (
  id               BIGSERIAL   PRIMARY KEY,
  receipt_id       TEXT        NOT NULL,
  policy_version   TEXT        NOT NULL REFERENCES consent_policies(version) ON UPDATE CASCADE,
  -- The decisions. Necessary is stored as TRUE for completeness of the receipt; it is not
  -- a choice and the interface does not offer it as one.
  necessary        BOOLEAN     NOT NULL DEFAULT TRUE,
  analytics        BOOLEAN     NOT NULL DEFAULT FALSE,
  marketing        BOOLEAN     NOT NULL DEFAULT FALSE,
  -- How the decision was made. 'implicit' is deliberately absent: there is no interaction
  -- in this system that produces consent without an explicit action.
  source           TEXT        NOT NULL,
  locale           TEXT        NOT NULL DEFAULT 'bn',
  decided_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  superseded_at    TIMESTAMPTZ,
  -- Set when this record replaced an earlier one, so a withdrawal can be told apart from
  -- a first decision without reading the whole chain.
  replaces_id      BIGINT      REFERENCES consent_records(id) ON DELETE SET NULL
);

ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_source_valid;
ALTER TABLE consent_records ADD CONSTRAINT consent_records_source_valid CHECK (
  source IN (
    'banner_accept_all',     -- "Accept all" in the banner
    'banner_reject_all',     -- "Reject all" in the banner
    'banner_save',           -- "Save choices" from the banner's own detail view
    'preferences_save',      -- the preferences page or the footer dialog
    'withdrawal',            -- every optional category turned off again
    'policy_version_change', -- a fresh decision taken because the policy moved on
    'admin_record'           -- recorded by an administrator on a visitor's request
  )
);

ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_locale_valid;
ALTER TABLE consent_records ADD CONSTRAINT consent_records_locale_valid
  CHECK (locale IN ('bn', 'en'));

-- The receipt is machine-generated; the cap is here so a forged cookie cannot store
-- arbitrary data in this column.
ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_receipt_shape;
ALTER TABLE consent_records ADD CONSTRAINT consent_records_receipt_shape
  CHECK (length(receipt_id) BETWEEN 16 AND 64);

-- Necessary is never false. If a row ever said otherwise the site could not have served
-- the request that wrote it.
ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_necessary_true;
ALTER TABLE consent_records ADD CONSTRAINT consent_records_necessary_true CHECK (necessary);

-- One record in force per receipt. A second live row for the same receipt would make
-- "what did they permit?" ambiguous, which is the one question this table exists to
-- answer. Superseded rows are exempt, so the history is kept.
CREATE UNIQUE INDEX IF NOT EXISTS consent_records_live_receipt_idx
  ON consent_records (receipt_id) WHERE superseded_at IS NULL;

CREATE INDEX IF NOT EXISTS consent_records_decided_idx ON consent_records (decided_at DESC);
CREATE INDEX IF NOT EXISTS consent_records_version_idx ON consent_records (policy_version, decided_at DESC);

-- ---------------------------------------------------------------------------
-- 3. Consent settings
--
-- One row, id 1. Retention and expiry bounds the owner can adjust, within limits the
-- database enforces: a nonsensical value here would silently disable the thing it
-- configures.
--
-- There is deliberately no "disable consent checks" column. The server-side permission
-- check is not configurable, because a setting that can turn it off is a setting that
-- will eventually be off.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS consent_settings (
  id                      SMALLINT    PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  -- How long a decision stands before the visitor is asked again.
  consent_lifetime_days   INTEGER     NOT NULL DEFAULT 180,
  -- How long consent records are kept. Longer than the lifetime on purpose: the receipt
  -- is the evidence that a decision was taken, and it outlives the decision itself.
  record_retention_days   INTEGER     NOT NULL DEFAULT 730,
  -- Retention for the optional data 0006 introduces. Stored here so every retention
  -- bound is in one place and the privacy page can state them all from one read.
  visitor_retention_days  INTEGER     NOT NULL DEFAULT 400,
  session_retention_days  INTEGER     NOT NULL DEFAULT 180,
  event_retention_days    INTEGER     NOT NULL DEFAULT 180,
  delivery_retention_days INTEGER     NOT NULL DEFAULT 90,
  -- The inactivity gap that ends a session. 30 minutes initially; configurable because
  -- every analytics product chooses differently and the number has to be documented
  -- alongside the metric, not buried in a constant.
  session_timeout_minutes INTEGER     NOT NULL DEFAULT 30,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by              INTEGER     REFERENCES admins(id) ON DELETE SET NULL
);

ALTER TABLE consent_settings DROP CONSTRAINT IF EXISTS consent_settings_bounds;
ALTER TABLE consent_settings ADD CONSTRAINT consent_settings_bounds CHECK (
  consent_lifetime_days   BETWEEN 30 AND 730
  AND record_retention_days   BETWEEN 90 AND 2555
  AND visitor_retention_days  BETWEEN 7 AND 800
  AND session_retention_days  BETWEEN 7 AND 800
  AND event_retention_days    BETWEEN 7 AND 800
  AND delivery_retention_days BETWEEN 7 AND 400
  AND session_timeout_minutes BETWEEN 5 AND 240
);

INSERT INTO consent_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. The first policy version
--
-- Inserted so the site has something to ask against on a fresh database. The wording is
-- the English and Bangla copy shipped in this batch; the owner can edit it, and editing
-- it materially is what a new version is for.
-- ---------------------------------------------------------------------------
INSERT INTO consent_policies (
  version, is_current, headline_bn, headline_en, body_bn, body_en, categories
) VALUES (
  '2026-12-15',
  TRUE,
  'আপনার পছন্দ',
  'Your choices',
  'এই ওয়েবসাইট চালানোর জন্য প্রয়োজনীয় কুকি সবসময় ব্যবহার হয়। পরিমাপ ও বিজ্ঞাপনের জন্য কিছুই চালু হয় না যতক্ষণ না আপনি অনুমতি দেন। আপনি যে কোনো সময় ফুটার থেকে সিদ্ধান্ত বদলাতে পারেন।',
  'Cookies needed to run this website are always used. Nothing for measurement or advertising runs unless you allow it. You can change your decision at any time from the footer.',
  jsonb_build_object(
    'strictly_necessary', jsonb_build_object(
      'title_bn', 'অপরিহার্য',
      'title_en', 'Strictly necessary',
      'body_bn', 'সাইন-ইন, ফর্ম সুরক্ষা এবং আপনার এই পছন্দটি মনে রাখার জন্য। এগুলো বন্ধ করা যায় না।',
      'body_en', 'Sign-in, form protection, and remembering this choice of yours. These cannot be turned off.'
    ),
    'analytics', jsonb_build_object(
      'title_bn', 'পরিমাপ',
      'title_en', 'Analytics',
      'body_bn', 'কোন পাতা দেখা হয়েছে তা গুনে রাখা, নাম বা যোগাযোগের তথ্য ছাড়াই। এটি আমাদের নিজস্ব সার্ভারে থাকে।',
      'body_en', 'Counting which pages were viewed, without any name or contact details. It stays on our own server.'
    ),
    'marketing', jsonb_build_object(
      'title_bn', 'বিজ্ঞাপন',
      'title_en', 'Marketing',
      'body_bn', 'কোন বিজ্ঞাপন থেকে আপনি এসেছেন তা বিজ্ঞাপন প্ল্যাটফর্মকে জানানো। অনুমতি না দিলে কোনো অনুরোধ পাঠানো হয় না।',
      'body_en', 'Telling an advertising platform which advert you arrived from. No request is sent unless you allow it.'
    )
  )
) ON CONFLICT (version) DO NOTHING;
