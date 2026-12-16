-- ===========================================================================
-- 0007 — Advertising and analytics integrations
--
-- GP-06.3. A registry of advertising destinations, every one of them disabled, and a
-- record of what was delivered where. No live account is connected by this migration and
-- none can be: `mode` starts at 'disabled' for every row, and the environment guard in
-- `src/lib/marketing/transport.ts` refuses outbound delivery outside production
-- regardless of what is stored here.
--
-- Credentials are the part to be careful about, so the rule is structural rather than
-- procedural: **there is no column in this schema that holds a secret.**
-- `credential_env` holds the NAME of the environment variable the server reads the token
-- from — `META_CAPI_ACCESS_TOKEN`, not the token. The admin interface shows whether that
-- variable is set, never its value, and nothing here is readable by a browser bundle.
--
-- `public_id` does hold a value, because a pixel id or a measurement id is published in
-- the page by design and is not a secret. It is validated by shape before it is stored
-- and is the only identifier that reaches the browser.
--
-- What this migration deliberately does NOT provide:
--
--   * No column for arbitrary HTML, JavaScript or a tracking tag. A container id is a
--     container id; a text area that ends up inside a <script> is a stored-XSS hole with
--     a business justification attached.
--   * No customer-identifier mapping, no advanced matching fields and no hashed email or
--     phone column. Those capabilities are deferred, and leaving the storage out is what
--     keeps them deferred.
--   * No monetary value, revenue, spend, impression or click column. None of those
--     figures exists in this system, and a nullable column for one is an invitation to
--     fill it with a guess. The dashboard reports them as "Not connected".
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The adapter registry
--
-- One row per destination. The row exists whether or not the owner ever uses it, so the
-- integrations page can list what is possible and show honestly that it is off.
--
-- `required_consent` is the category that must be permitted before this destination may
-- be loaded or delivered to. It is a column rather than a code constant because the
-- consent administration screen reads it to explain the mapping to the owner, and
-- because getting it wrong for one adapter should not require a deploy to correct.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marketing_integrations (
  key                   TEXT        PRIMARY KEY,
  display_name          TEXT        NOT NULL,
  vendor                TEXT        NOT NULL,
  surface               TEXT        NOT NULL,
  required_consent      TEXT        NOT NULL,
  -- 'disabled' | 'test' | 'live'. Nothing leaves the machine below 'live', and 'live'
  -- additionally requires the production environment guard to agree.
  mode                  TEXT        NOT NULL DEFAULT 'disabled',
  -- The published identifier (pixel id, measurement id, container id, conversion label).
  public_id             TEXT        NOT NULL DEFAULT '',
  -- The NAME of the environment variable holding the server-side secret. Never a secret.
  credential_env        TEXT        NOT NULL DEFAULT '',
  -- Which registry events map to which destination event name.
  event_map             JSONB       NOT NULL DEFAULT '{}'::jsonb,
  -- Diagnostics, written by the integrations page's "check configuration" action. It
  -- validates shape and credential presence locally; it does not contact the vendor.
  last_checked_at       TIMESTAMPTZ,
  last_check_status     TEXT        NOT NULL DEFAULT 'never_checked',
  last_check_detail     TEXT        NOT NULL DEFAULT '',
  notes_bn              TEXT        NOT NULL DEFAULT '',
  notes_en              TEXT        NOT NULL DEFAULT '',
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by            INTEGER     REFERENCES admins(id) ON DELETE SET NULL
);

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_mode_valid;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_mode_valid
  CHECK (mode IN ('disabled', 'test', 'live'));

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_consent_valid;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_consent_valid
  CHECK (required_consent IN ('analytics', 'marketing'));

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_surface_valid;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_surface_valid
  CHECK (surface IN ('browser', 'server', 'both'));

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_check_status_valid;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_check_status_valid
  CHECK (last_check_status IN ('never_checked', 'ok', 'incomplete', 'invalid', 'disabled'));

-- The published identifier is a short token, not markup. Letters, digits, dash,
-- underscore and dot only — enough for every id these platforms issue, and not enough for
-- a tag. The emptiness case is the unconfigured one.
ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_public_id_shape;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_public_id_shape
  CHECK (public_id = '' OR (public_id ~ '^[A-Za-z0-9._-]{3,64}$'));

-- An environment variable name, in the shape environment variables come in. This is also
-- what stops a token being pasted into this column by mistake: a token is not uppercase
-- snake case, and a value that looks like one is rejected rather than stored.
ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_credential_env_shape;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_credential_env_shape
  CHECK (credential_env = '' OR (credential_env ~ '^[A-Z][A-Z0-9_]{2,63}$'));

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_event_map_object;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_event_map_object
  CHECK (jsonb_typeof(event_map) = 'object' AND length(event_map::text) <= 4000);

ALTER TABLE marketing_integrations DROP CONSTRAINT IF EXISTS marketing_integrations_lengths;
ALTER TABLE marketing_integrations ADD CONSTRAINT marketing_integrations_lengths CHECK (
  length(key) BETWEEN 3 AND 40
  AND length(display_name) BETWEEN 1 AND 80
  AND length(vendor) BETWEEN 1 AND 40
  AND length(last_check_detail) <= 500
  AND length(notes_bn) <= 1000 AND length(notes_en) <= 1000
);

-- The six adapters GP-06 covers. Every one disabled, every one unconfigured.
--
-- There is no separate YouTube row. YouTube advertising is measured through Google Ads
-- conversion tracking and campaign parameters; a "YouTube pixel" does not exist, and
-- inventing a row for one would misrepresent what the platform offers.
INSERT INTO marketing_integrations (key, display_name, vendor, surface, required_consent, credential_env, notes_en, notes_bn) VALUES
  ('meta_pixel',          'Meta Pixel',                     'meta',   'browser', 'marketing', '',                        'Browser tag. PageView, ViewContent, Lead, Contact. Inquiry submission is never mapped to Purchase.', 'ব্রাউজার ট্যাগ। অনুসন্ধান জমাকে কখনও Purchase হিসেবে পাঠানো হয় না।'),
  ('meta_capi',           'Meta Conversions API',           'meta',   'server',  'marketing', 'META_CAPI_ACCESS_TOKEN',  'Server-side delivery, sharing event ids with the browser tag. No customer identifiers are transmitted.', 'সার্ভার থেকে পাঠানো হয়। গ্রাহকের কোনো শনাক্তকারী তথ্য পাঠানো হয় না।'),
  ('ga4',                 'Google Analytics 4',             'google', 'browser', 'analytics', 'GA4_API_SECRET',          'page_view, view_item, generate_lead. No personal information in any parameter.', 'কোনো প্যারামিটারে ব্যক্তিগত তথ্য থাকে না।'),
  ('gtm',                 'Google Tag Manager',             'google', 'browser', 'analytics', '',                        'Container loading stays behind the consent engine. No arbitrary tag may load from an id alone.', 'অনুমতি ছাড়া কনটেইনার লোড হয় না।'),
  ('google_ads',          'Google Ads conversion tracking', 'google', 'both',    'marketing', 'GOOGLE_ADS_DEVELOPER_TOKEN', 'Lead created, qualified and converted. No monetary value is reported.', 'কোনো আর্থিক মান পাঠানো হয় না।'),
  ('google_consent_mode', 'Google Consent Mode',            'google', 'browser', 'analytics', '',                        'Signal mapping only. Optional signals default to denied and no pre-consent ping is sent.', 'শুধু সংকেত মিলিয়ে দেওয়া। অনুমতির আগে কিছু পাঠানো হয় না।')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Delivery records
--
-- What was sent, to where, and what happened. One row per (logical event, destination),
-- which is what makes a retry an update rather than a duplicate — and what lets the
-- diagnostics page answer "was this delivered?" with a fact.
--
-- 'skipped' and 'disabled' are outcomes, not failures. A conversion that was not
-- delivered because the visitor refused marketing is working correctly, and recording it
-- as an error would make the error log meaningless.
--
-- `payload_digest` is a hash of the payload that was built, for comparing a retry against
-- the original. It is not the payload, and there is no column for the payload: a stored
-- advertising payload is a stored copy of whatever was in it.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marketing_deliveries (
  id               BIGSERIAL   PRIMARY KEY,
  -- The logical event this delivery represents. Shared with the browser tag so the
  -- destination can deduplicate across the two surfaces.
  logical_event_id UUID        NOT NULL,
  destination      TEXT        NOT NULL REFERENCES marketing_integrations(key) ON UPDATE CASCADE ON DELETE CASCADE,
  event_name       TEXT        NOT NULL,
  inquiry_id       INTEGER     REFERENCES inquiries(id) ON DELETE SET NULL,
  status           TEXT        NOT NULL DEFAULT 'pending',
  attempts         INTEGER     NOT NULL DEFAULT 0,
  failure_category TEXT        NOT NULL DEFAULT '',
  last_attempt_at  TIMESTAMPTZ,
  delivered_at     TIMESTAMPTZ,
  payload_digest   TEXT        NOT NULL DEFAULT '',
  -- Which transport actually carried it. 'mock' is the only value development and tests
  -- can produce, and it is recorded so a mocked delivery can never be read later as a
  -- real one.
  transport        TEXT        NOT NULL DEFAULT 'mock',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE marketing_deliveries DROP CONSTRAINT IF EXISTS marketing_deliveries_status_valid;
ALTER TABLE marketing_deliveries ADD CONSTRAINT marketing_deliveries_status_valid
  CHECK (status IN ('pending', 'accepted', 'failed', 'skipped', 'disabled'));

ALTER TABLE marketing_deliveries DROP CONSTRAINT IF EXISTS marketing_deliveries_transport_valid;
ALTER TABLE marketing_deliveries ADD CONSTRAINT marketing_deliveries_transport_valid
  CHECK (transport IN ('mock', 'stub', 'live'));

ALTER TABLE marketing_deliveries DROP CONSTRAINT IF EXISTS marketing_deliveries_failure_valid;
ALTER TABLE marketing_deliveries ADD CONSTRAINT marketing_deliveries_failure_valid CHECK (
  failure_category IN (
    '', 'not_configured', 'consent_denied', 'consent_withdrawn', 'disabled',
    'validation', 'timeout', 'network', 'rejected', 'rate_limited', 'unexpected'
  )
);

ALTER TABLE marketing_deliveries DROP CONSTRAINT IF EXISTS marketing_deliveries_bounds;
ALTER TABLE marketing_deliveries ADD CONSTRAINT marketing_deliveries_bounds CHECK (
  attempts >= 0 AND attempts <= 20
  AND length(event_name) BETWEEN 1 AND 60
  AND length(payload_digest) <= 64
);

-- A delivered row has a time; a pending one does not. Without this the dashboard could
-- show a delivery that is both accepted and never attempted.
ALTER TABLE marketing_deliveries DROP CONSTRAINT IF EXISTS marketing_deliveries_accepted_has_time;
ALTER TABLE marketing_deliveries ADD CONSTRAINT marketing_deliveries_accepted_has_time
  CHECK (status <> 'accepted' OR delivered_at IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS marketing_deliveries_identity_idx
  ON marketing_deliveries (logical_event_id, destination);
CREATE INDEX IF NOT EXISTS marketing_deliveries_status_idx ON marketing_deliveries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_deliveries_dest_idx   ON marketing_deliveries (destination, created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_deliveries_lead_idx   ON marketing_deliveries (inquiry_id) WHERE inquiry_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Campaign links
--
-- The UTM builder's saved links. Stored so the owner can find a link again and so the
-- acquisition report can tell a campaign it generated from one it merely observed.
--
-- A saved link is a string. It is not a campaign: nothing here books, funds or activates
-- advertising, and the dashboard says so next to every row.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS campaign_links (
  id           SERIAL      PRIMARY KEY,
  label        TEXT        NOT NULL,
  destination  TEXT        NOT NULL,
  utm_source   TEXT        NOT NULL DEFAULT '',
  utm_medium   TEXT        NOT NULL DEFAULT '',
  utm_campaign TEXT        NOT NULL DEFAULT '',
  utm_content  TEXT        NOT NULL DEFAULT '',
  utm_term     TEXT        NOT NULL DEFAULT '',
  preset       TEXT        NOT NULL DEFAULT 'custom',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   INTEGER     REFERENCES admins(id) ON DELETE SET NULL
);

-- The destination is a path on this site. Not a URL: a stored absolute destination is a
-- redirect somebody else controls, and these links are published.
ALTER TABLE campaign_links DROP CONSTRAINT IF EXISTS campaign_links_destination_relative;
ALTER TABLE campaign_links ADD CONSTRAINT campaign_links_destination_relative
  CHECK (destination LIKE '/%' AND destination NOT LIKE '//%' AND destination NOT LIKE '%:%');

ALTER TABLE campaign_links DROP CONSTRAINT IF EXISTS campaign_links_lengths;
ALTER TABLE campaign_links ADD CONSTRAINT campaign_links_lengths CHECK (
  length(label) BETWEEN 1 AND 120
  AND length(destination) <= 300
  AND length(utm_source) <= 150 AND length(utm_medium) <= 150 AND length(utm_campaign) <= 150
  AND length(utm_content) <= 150 AND length(utm_term) <= 150
);

ALTER TABLE campaign_links DROP CONSTRAINT IF EXISTS campaign_links_preset_valid;
ALTER TABLE campaign_links ADD CONSTRAINT campaign_links_preset_valid CHECK (
  preset IN ('facebook', 'instagram', 'google_ads', 'youtube', 'organic_social', 'email', 'referral', 'custom')
);

CREATE INDEX IF NOT EXISTS campaign_links_campaign_idx ON campaign_links (utm_campaign, created_at DESC);
