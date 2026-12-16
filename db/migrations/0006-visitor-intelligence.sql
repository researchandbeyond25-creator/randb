-- ===========================================================================
-- 0006 — First-party visitor intelligence
--
-- GP-06.2. Everything here is optional data that exists only where 0005 recorded an
-- analytics permission. There is no row in this migration that may be written without
-- one, and the application checks that on the server, not only in the browser.
--
-- The identifier is the part worth being careful about, so it is worth saying exactly
-- what it is: `visitors.visitor_id` is a random UUID generated on the server, stored in
-- a first-party cookie, and connected to nothing else. It is not derived from the IP
-- address, the user agent, the screen, the fonts, a canvas, or anything else about the
-- device, and it cannot be recognised on another website. It is pseudonymous, not
-- anonymous: while the cookie exists it links one browser's page views together, which
-- is the whole point of it and also the reason it needs permission.
--
-- What this migration deliberately does NOT provide:
--
--   * No IP address column. Not on the visitor, not on the session, not on the event.
--     `inquiries.ip_address` exists for rate limiting and stays out of this entirely.
--   * No user agent, no device, no screen, no font, no canvas and no language
--     fingerprint. There is nowhere to put one.
--   * No cross-site identifier and no identity graph.
--   * No column for form contents, page text, keystrokes or clipboard data. Event
--     payloads are the bounded, named columns below plus a `props` object that the
--     application fills from an allowlist — never from arbitrary client input.
--   * No session replay and no heatmap storage. There is no coordinate, no DOM snapshot
--     and no recording table, and adding one would be a new migration and a new
--     conversation.
--   * No backfill. Every page view before this migration has no row and will not get
--     one. Browsing history that was never recorded cannot be reconstructed, and
--     inventing it would make every number here a lie.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The event registry
--
-- Event names are a closed set held in a table rather than an enum so the owner can see
-- them, and so the collection endpoint can reject anything else by lookup instead of by
-- a hard-coded list that drifts. `src/lib/analytics/events.ts` is the source of truth and
-- this table mirrors it; the rows below are the initial registry.
--
-- `is_authoritative` marks the events a browser may never claim: a lead was created, a
-- lead was qualified, a lead converted. Those are facts the server knows from its own
-- database, and accepting a client's word for them would let anybody inflate the funnel
-- by posting JSON.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_event_types (
  name             TEXT        PRIMARY KEY,
  category         TEXT        NOT NULL,
  required_consent TEXT        NOT NULL DEFAULT 'analytics',
  is_authoritative BOOLEAN     NOT NULL DEFAULT FALSE,
  is_enabled       BOOLEAN     NOT NULL DEFAULT TRUE,
  description_bn   TEXT        NOT NULL DEFAULT '',
  description_en   TEXT        NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE analytics_event_types DROP CONSTRAINT IF EXISTS analytics_event_types_category_valid;
ALTER TABLE analytics_event_types ADD CONSTRAINT analytics_event_types_category_valid
  CHECK (category IN ('page', 'engagement', 'intent', 'conversion', 'lifecycle'));

ALTER TABLE analytics_event_types DROP CONSTRAINT IF EXISTS analytics_event_types_consent_valid;
ALTER TABLE analytics_event_types ADD CONSTRAINT analytics_event_types_consent_valid
  CHECK (required_consent IN ('analytics', 'marketing'));

ALTER TABLE analytics_event_types DROP CONSTRAINT IF EXISTS analytics_event_types_name_shape;
ALTER TABLE analytics_event_types ADD CONSTRAINT analytics_event_types_name_shape
  CHECK (name ~ '^[a-z][a-z0-9_]{2,39}$');

INSERT INTO analytics_event_types (name, category, is_authoritative, description_en, description_bn) VALUES
  ('page_view',            'page',       FALSE, 'A page was opened.', 'একটি পাতা খোলা হয়েছে।'),
  ('service_view',         'engagement', FALSE, 'A service detail page was opened.', 'একটি সেবার পাতা খোলা হয়েছে।'),
  ('product_view',         'engagement', FALSE, 'A product detail page was opened.', 'একটি পণ্যের পাতা খোলা হয়েছে।'),
  ('project_view',         'engagement', FALSE, 'A project detail page was opened.', 'একটি প্রকল্পের পাতা খোলা হয়েছে।'),
  ('case_study_view',      'engagement', FALSE, 'A case study was opened.', 'একটি কেস স্টাডি খোলা হয়েছে।'),
  ('cta_click',            'intent',     FALSE, 'An approved call-to-action was clicked.', 'একটি অনুমোদিত বোতামে ক্লিক হয়েছে।'),
  ('consultation_start',   'intent',     FALSE, 'The consultation flow was started.', 'পরামর্শের ধাপ শুরু হয়েছে।'),
  ('form_start',           'intent',     FALSE, 'The inquiry form was focused for the first time.', 'ফর্মে প্রথমবার লেখা শুরু হয়েছে।'),
  ('form_submit_attempt',  'intent',     FALSE, 'A submission was attempted. Not a lead: it may have failed validation.', 'জমা দেওয়ার চেষ্টা হয়েছে। এটি লিড নয়।'),
  ('contact_link_click',   'intent',     FALSE, 'A WhatsApp, email or phone link was opened. Not a conversation.', 'যোগাযোগের লিংক খোলা হয়েছে। কথা হয়েছে এমন নয়।'),
  ('lead_created',         'conversion', TRUE,  'The server stored an inquiry. Server-side only.', 'সার্ভার একটি অনুসন্ধান সংরক্ষণ করেছে।'),
  ('lead_qualified',       'lifecycle',  TRUE,  'An administrator marked a lead qualified. Server-side only.', 'একজন প্রশাসক লিডটিকে যোগ্য চিহ্নিত করেছেন।'),
  ('lead_converted',       'lifecycle',  TRUE,  'An administrator marked a lead converted. Not a confirmed payment.', 'একজন প্রশাসক লিডটিকে রূপান্তরিত চিহ্নিত করেছেন। এটি নিশ্চিত অর্থপ্রাপ্তি নয়।')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Visitors
--
-- One row per consented browser. `consent_receipt_id` records which permission this
-- identifier was created under, so a withdrawal can find and remove exactly the
-- identifiers it covers — and so an identifier can never exist without one.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitors (
  visitor_id         UUID        PRIMARY KEY,
  consent_receipt_id TEXT        NOT NULL,
  first_seen_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  session_count      INTEGER     NOT NULL DEFAULT 0,
  -- Set when consent is withdrawn. The row is retained only long enough for the cleanup
  -- job to remove it; nothing reads a withdrawn visitor, and no new event may reference
  -- one.
  withdrawn_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE visitors DROP CONSTRAINT IF EXISTS visitors_receipt_shape;
ALTER TABLE visitors ADD CONSTRAINT visitors_receipt_shape
  CHECK (length(consent_receipt_id) BETWEEN 16 AND 64);

ALTER TABLE visitors DROP CONSTRAINT IF EXISTS visitors_session_count_sane;
ALTER TABLE visitors ADD CONSTRAINT visitors_session_count_sane
  CHECK (session_count >= 0 AND session_count <= 100000);

CREATE INDEX IF NOT EXISTS visitors_last_seen_idx ON visitors (last_seen_at);
CREATE INDEX IF NOT EXISTS visitors_withdrawn_idx ON visitors (withdrawn_at) WHERE withdrawn_at IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Sessions
--
-- A session is a run of activity by one consented visitor with no gap longer than
-- `consent_settings.session_timeout_minutes`. The timeout is configuration, not a
-- constant, and every metric that counts sessions has to state it.
--
-- The acquisition columns are the same five UTM fields, referring host and landing path
-- that GP-05 already records per lead, held here per session instead. `provenance` keeps
-- the same vocabulary and the same rule: 'unknown' is never reported as 'direct'.
--
-- The paid-click identifiers are nullable and are written only where marketing
-- permission exists. An analytics-only visitor gets a session with no click id, which is
-- the correct outcome and not a gap to be filled in later.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitor_sessions (
  session_id        UUID        PRIMARY KEY,
  visitor_id        UUID        NOT NULL REFERENCES visitors(visitor_id) ON DELETE CASCADE,
  started_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_activity_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at          TIMESTAMPTZ,
  is_first_session  BOOLEAN     NOT NULL DEFAULT FALSE,
  page_view_count   INTEGER     NOT NULL DEFAULT 0,
  event_count       INTEGER     NOT NULL DEFAULT 0,
  landing_path      TEXT        NOT NULL DEFAULT '',
  referrer_host     TEXT        NOT NULL DEFAULT '',
  utm_source        TEXT        NOT NULL DEFAULT '',
  utm_medium        TEXT        NOT NULL DEFAULT '',
  utm_campaign      TEXT        NOT NULL DEFAULT '',
  utm_content       TEXT        NOT NULL DEFAULT '',
  utm_term          TEXT        NOT NULL DEFAULT '',
  provenance        TEXT        NOT NULL DEFAULT 'unknown',
  -- Paid click identifiers. Marketing permission only.
  gclid             TEXT,
  gbraid            TEXT,
  wbraid            TEXT,
  fbclid            TEXT,
  locale            TEXT        NOT NULL DEFAULT 'bn',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE visitor_sessions DROP CONSTRAINT IF EXISTS visitor_sessions_provenance_valid;
ALTER TABLE visitor_sessions ADD CONSTRAINT visitor_sessions_provenance_valid
  CHECK (provenance IN ('campaign', 'referrer', 'direct', 'manual', 'unknown'));

ALTER TABLE visitor_sessions DROP CONSTRAINT IF EXISTS visitor_sessions_locale_valid;
ALTER TABLE visitor_sessions ADD CONSTRAINT visitor_sessions_locale_valid
  CHECK (locale IN ('bn', 'en'));

-- The same caps GP-05 put on lead attribution, for the same reason: these values come
-- straight off the query string.
ALTER TABLE visitor_sessions DROP CONSTRAINT IF EXISTS visitor_sessions_lengths;
ALTER TABLE visitor_sessions ADD CONSTRAINT visitor_sessions_lengths CHECK (
  length(utm_source) <= 150 AND length(utm_medium) <= 150 AND length(utm_campaign) <= 150
  AND length(utm_content) <= 150 AND length(utm_term) <= 150
  AND length(referrer_host) <= 253 AND length(landing_path) <= 300
  AND (gclid  IS NULL OR length(gclid)  BETWEEN 1 AND 200)
  AND (gbraid IS NULL OR length(gbraid) BETWEEN 1 AND 200)
  AND (wbraid IS NULL OR length(wbraid) BETWEEN 1 AND 200)
  AND (fbclid IS NULL OR length(fbclid) BETWEEN 1 AND 200)
);

ALTER TABLE visitor_sessions DROP CONSTRAINT IF EXISTS visitor_sessions_counts_sane;
ALTER TABLE visitor_sessions ADD CONSTRAINT visitor_sessions_counts_sane CHECK (
  page_view_count >= 0 AND page_view_count <= 100000
  AND event_count >= 0 AND event_count <= 100000
  AND last_activity_at >= started_at
);

CREATE INDEX IF NOT EXISTS visitor_sessions_visitor_idx  ON visitor_sessions (visitor_id, started_at DESC);
CREATE INDEX IF NOT EXISTS visitor_sessions_started_idx  ON visitor_sessions (started_at DESC);
CREATE INDEX IF NOT EXISTS visitor_sessions_campaign_idx ON visitor_sessions (utm_campaign, started_at DESC) WHERE utm_campaign <> '';
CREATE INDEX IF NOT EXISTS visitor_sessions_source_idx   ON visitor_sessions (utm_source, utm_medium, started_at DESC);
CREATE INDEX IF NOT EXISTS visitor_sessions_landing_idx  ON visitor_sessions (landing_path, started_at DESC) WHERE landing_path <> '';
-- Partial index for the open-session lookup the collection endpoint does on every event.
CREATE INDEX IF NOT EXISTS visitor_sessions_open_idx     ON visitor_sessions (visitor_id, last_activity_at DESC) WHERE ended_at IS NULL;

-- ---------------------------------------------------------------------------
-- 4. Events
--
-- Bounded columns, an allowlisted `props` object, and a server-set timestamp.
--
-- `occurred_at` is written by the server. A client-supplied time is a client-supplied
-- fact, and the first thing an abusive client would do is backdate.
--
-- `event_id` is supplied by the caller so a retried beacon is stored once. It is unique,
-- which is what makes lead creation and conversion idempotent rather than
-- nearly-idempotent.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_events (
  id           BIGSERIAL   PRIMARY KEY,
  event_id     UUID        NOT NULL UNIQUE,
  name         TEXT        NOT NULL REFERENCES analytics_event_types(name) ON UPDATE CASCADE,
  occurred_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  visitor_id   UUID        REFERENCES visitors(visitor_id) ON DELETE CASCADE,
  session_id   UUID        REFERENCES visitor_sessions(session_id) ON DELETE CASCADE,
  -- Path only, never a full URL: everything after the "?" is dropped before storage, so a
  -- reference code or an email address in a query string cannot land here.
  path         TEXT        NOT NULL DEFAULT '',
  entity_type  TEXT,
  entity_id    INTEGER,
  cta_id       TEXT,
  -- For an authoritative server event, the lead it concerns.
  inquiry_id   INTEGER     REFERENCES inquiries(id) ON DELETE SET NULL,
  -- The campaign context in force when the event happened, denormalised so a report does
  -- not have to join three tables per row and so a later session edit cannot rewrite
  -- history.
  utm_source   TEXT        NOT NULL DEFAULT '',
  utm_medium   TEXT        NOT NULL DEFAULT '',
  utm_campaign TEXT        NOT NULL DEFAULT '',
  props        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_entity_valid;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_entity_valid CHECK (
  entity_type IS NULL OR entity_type IN ('service', 'product', 'project', 'case_study', 'industry', 'page')
);

ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_lengths;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_lengths CHECK (
  length(path) <= 300
  AND (cta_id IS NULL OR length(cta_id) BETWEEN 1 AND 60)
  AND length(utm_source) <= 150 AND length(utm_medium) <= 150 AND length(utm_campaign) <= 150
);

-- A path, never a URL. Anything with a scheme, a host or a query string has not been
-- sanitised, and the storage layer should say so rather than keep it.
ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_path_shape;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_path_shape CHECK (
  path = '' OR (path LIKE '/%' AND path NOT LIKE '%?%' AND path NOT LIKE '%#%' AND path NOT LIKE '//%')
);

-- The payload is an object, and a small one. The allowlist that decides which keys may
-- appear lives in application code; this is the backstop that keeps a mistake there from
-- becoming an unbounded column. A key count would be the better check, but counting keys
-- needs a subquery and PostgreSQL does not allow one in a CHECK — the serialised length
-- bounds the same thing from the outside.
ALTER TABLE analytics_events DROP CONSTRAINT IF EXISTS analytics_events_props_bounded;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_props_bounded CHECK (
  jsonb_typeof(props) = 'object'
  AND length(props::text) <= 2000
);

CREATE INDEX IF NOT EXISTS analytics_events_time_idx     ON analytics_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_name_time_idx ON analytics_events (name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_session_idx  ON analytics_events (session_id, occurred_at) WHERE session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS analytics_events_visitor_idx  ON analytics_events (visitor_id, occurred_at) WHERE visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS analytics_events_entity_idx   ON analytics_events (entity_type, entity_id, occurred_at DESC) WHERE entity_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS analytics_events_lead_idx     ON analytics_events (inquiry_id, occurred_at) WHERE inquiry_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 5. Lead ↔ visitor association
--
-- A lead may have a visitor behind it, and usually will not: the form works without any
-- optional permission, and that is a requirement rather than an edge case. A missing row
-- here means "this lead was not tracked", which is a different statement from "this lead
-- came from nowhere", and the dashboard is required to keep them apart.
--
-- One row per lead at most. The association is made at submission time from the session
-- that submitted, and never backwards over browsing that happened without permission.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lead_visitors (
  inquiry_id    INTEGER     PRIMARY KEY REFERENCES inquiries(id) ON DELETE CASCADE,
  visitor_id    UUID        NOT NULL REFERENCES visitors(visitor_id) ON DELETE CASCADE,
  session_id    UUID        REFERENCES visitor_sessions(session_id) ON DELETE SET NULL,
  basis         TEXT        NOT NULL DEFAULT 'submitted_in_session',
  associated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE lead_visitors DROP CONSTRAINT IF EXISTS lead_visitors_basis_valid;
ALTER TABLE lead_visitors ADD CONSTRAINT lead_visitors_basis_valid
  CHECK (basis IN ('submitted_in_session', 'admin_linked'));

CREATE INDEX IF NOT EXISTS lead_visitors_visitor_idx ON lead_visitors (visitor_id);
CREATE INDEX IF NOT EXISTS lead_visitors_session_idx ON lead_visitors (session_id) WHERE session_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 6. Attribution continuity on the lead
--
-- GP-05 recorded one attribution row per lead: the parameters present on the submission.
-- GP-06 adds the touches either side of it, for the leads where a consented session
-- actually observed them.
--
-- Every column is additive and nullable or empty-defaulted, so every existing row keeps
-- exactly the meaning it had. First touch is written once and never overwritten — that is
-- enforced in `src/lib/crm/attribution.ts` and restated here because it is the rule most
-- easily broken by a well-meaning update.
-- ---------------------------------------------------------------------------
ALTER TABLE lead_attribution
  ADD COLUMN IF NOT EXISTS visitor_id             UUID        REFERENCES visitors(visitor_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS session_id             UUID        REFERENCES visitor_sessions(session_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS first_touch_at         TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_touch_source     TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS first_touch_medium     TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS first_touch_campaign   TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS first_touch_provenance TEXT        NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS last_touch_at          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_touch_source      TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_touch_medium      TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_touch_campaign    TEXT        NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_touch_provenance  TEXT        NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS touch_count            INTEGER     NOT NULL DEFAULT 0;

ALTER TABLE lead_attribution DROP CONSTRAINT IF EXISTS lead_attribution_touch_provenance_valid;
ALTER TABLE lead_attribution ADD CONSTRAINT lead_attribution_touch_provenance_valid CHECK (
  first_touch_provenance IN ('campaign', 'referrer', 'direct', 'manual', 'unknown')
  AND last_touch_provenance IN ('campaign', 'referrer', 'direct', 'manual', 'unknown')
);

ALTER TABLE lead_attribution DROP CONSTRAINT IF EXISTS lead_attribution_touch_lengths;
ALTER TABLE lead_attribution ADD CONSTRAINT lead_attribution_touch_lengths CHECK (
  length(first_touch_source) <= 150 AND length(first_touch_medium) <= 150 AND length(first_touch_campaign) <= 150
  AND length(last_touch_source) <= 150 AND length(last_touch_medium) <= 150 AND length(last_touch_campaign) <= 150
  AND touch_count >= 0 AND touch_count <= 10000
);

CREATE INDEX IF NOT EXISTS lead_attribution_visitor_idx ON lead_attribution (visitor_id) WHERE visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lead_attribution_first_touch_idx ON lead_attribution (first_touch_campaign) WHERE first_touch_campaign <> '';
