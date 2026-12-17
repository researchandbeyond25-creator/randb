-- ===========================================================================
-- 0010 — SEO management and the redirect registry
--
-- GP-07.2. The bilingual metadata foundation already exists and is **not** rebuilt here.
-- `services`, `products`, `projects` and `case_studies` have carried `seo_title_*`,
-- `seo_description_*`, `seo_canonical`, `seo_noindex` and `seo_og_media_id` since GP-02B,
-- and `cmsMetadata()` is already the one generator that reads them. This migration adds
-- only what was missing:
--
--   1. the three fields those tables lack (nofollow, Open Graph title and description),
--   2. a place to put metadata for routes that are not CMS entities — the homepage and the
--      published static pages,
--   3. site-wide defaults, so a page with nothing of its own still has a sensible title
--      and sharing image,
--   4. a redirect registry for legitimate public paths.
--
-- The fallback hierarchy is therefore: entity or page record → site defaults → the
-- page's own content. One chain, resolved in `src/lib/seo/resolve.ts`, with no second
-- source of metadata anywhere.
--
-- The redirect table is the part that needs care, because a redirect registry is an open
-- redirect waiting to happen. The constraints below are the protection, and they are in
-- the database so that no application path can bypass them:
--
--   * a destination is a same-site absolute path, or one of the few external hosts the
--     owner has explicitly allowed; there is no free-text URL column,
--   * a source can never be an admin, API, authentication, asset or Next.js internal path,
--   * a source cannot equal its destination, and a source is unique, so one path can never
--     have two answers.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The three missing entity fields
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['services', 'products', 'projects', 'case_studies'] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS seo_nofollow BOOLEAN NOT NULL DEFAULT FALSE', t);
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS seo_og_title_bn TEXT NOT NULL DEFAULT ''''', t);
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS seo_og_title_en TEXT NOT NULL DEFAULT ''''', t);
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS seo_og_description_bn TEXT NOT NULL DEFAULT ''''', t);
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS seo_og_description_en TEXT NOT NULL DEFAULT ''''', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Site-wide SEO defaults
--
-- One row, enforced by the primary key being a constant. `organization_*` feeds the
-- structured-data generator, which emits only what is filled in: an empty field produces
-- no property rather than a plausible invention.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seo_defaults (
  id                     BOOLEAN     PRIMARY KEY DEFAULT TRUE,
  title_suffix_bn        TEXT        NOT NULL DEFAULT '',
  title_suffix_en        TEXT        NOT NULL DEFAULT '',
  description_bn         TEXT        NOT NULL DEFAULT '',
  description_en         TEXT        NOT NULL DEFAULT '',
  og_media_id            INTEGER     REFERENCES media_assets (id) ON DELETE SET NULL,
  organization_name      TEXT        NOT NULL DEFAULT '',
  organization_legal_name TEXT       NOT NULL DEFAULT '',
  organization_email     TEXT        NOT NULL DEFAULT '',
  organization_phone     TEXT        NOT NULL DEFAULT '',
  organization_area      TEXT        NOT NULL DEFAULT '',
  same_as               JSONB       NOT NULL DEFAULT '[]'::jsonb,
  structured_data_enabled BOOLEAN    NOT NULL DEFAULT TRUE,
  updated_by             INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT seo_defaults_single_row CHECK (id),
  CONSTRAINT seo_defaults_same_as_is_array CHECK (jsonb_typeof(same_as) = 'array'),
  CONSTRAINT seo_defaults_bounded CHECK (
    length(title_suffix_bn) <= 120 AND length(title_suffix_en) <= 120
    AND length(description_bn) <= 320 AND length(description_en) <= 320
    AND length(same_as::text) <= 2000
  )
);

INSERT INTO seo_defaults (id, title_suffix_bn, title_suffix_en, organization_name)
VALUES (TRUE, 'রিসার্চ অ্যান্ড বিয়ন্ড', 'Research & Beyond', 'Research & Beyond')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Per-route metadata for non-entity pages
--
-- Keyed by the Bangla path, which is this site's canonical form; the English route is
-- `/en` + that path and shares the record, because the two are one page in two languages.
-- `is_managed` marks the routes this release knows about, so the SEO workspace can list
-- them without a developer editing a second list.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seo_pages (
  path                  TEXT        PRIMARY KEY,
  label                 TEXT        NOT NULL,
  title_bn              TEXT        NOT NULL DEFAULT '',
  title_en              TEXT        NOT NULL DEFAULT '',
  description_bn        TEXT        NOT NULL DEFAULT '',
  description_en        TEXT        NOT NULL DEFAULT '',
  og_title_bn           TEXT        NOT NULL DEFAULT '',
  og_title_en           TEXT        NOT NULL DEFAULT '',
  og_description_bn     TEXT        NOT NULL DEFAULT '',
  og_description_en     TEXT        NOT NULL DEFAULT '',
  og_media_id           INTEGER     REFERENCES media_assets (id) ON DELETE SET NULL,
  canonical             TEXT        NOT NULL DEFAULT '',
  noindex               BOOLEAN     NOT NULL DEFAULT FALSE,
  nofollow              BOOLEAN     NOT NULL DEFAULT FALSE,
  in_sitemap            BOOLEAN     NOT NULL DEFAULT TRUE,
  sitemap_priority      NUMERIC(2,1) NOT NULL DEFAULT 0.5,
  is_managed            BOOLEAN     NOT NULL DEFAULT TRUE,
  updated_by            INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A managed path is an absolute, same-site, Bangla-form path. `/` is the homepage.
  CONSTRAINT seo_pages_path_shape CHECK (path = '/' OR path ~ '^/[a-z0-9][a-z0-9/_-]*$'),
  CONSTRAINT seo_pages_not_english_prefix CHECK (path !~ '^/en(/|$)'),
  -- A canonical is empty (meaning "this page") or a same-site absolute path. There is no
  -- way to point a canonical at another site from this column.
  CONSTRAINT seo_pages_canonical_shape CHECK (canonical = '' OR canonical ~ '^/[A-Za-z0-9/_?=&.-]*$'),
  CONSTRAINT seo_pages_priority_range CHECK (sitemap_priority >= 0.0 AND sitemap_priority <= 1.0),
  CONSTRAINT seo_pages_bounded CHECK (
    length(title_bn) <= 120 AND length(title_en) <= 120
    AND length(description_bn) <= 320 AND length(description_en) <= 320
    AND length(og_title_bn) <= 120 AND length(og_title_en) <= 120
    AND length(og_description_bn) <= 320 AND length(og_description_en) <= 320
  )
);

-- The routes that exist in this release. Titles stay empty: an empty title falls back to
-- the page's own heading, which is already correct, and pre-filling them with a guess
-- would silently replace good copy with worse copy.
INSERT INTO seo_pages (path, label, in_sitemap, sitemap_priority) VALUES
  ('/',              'Homepage',          TRUE, 1.0),
  ('/services',      'Services index',    TRUE, 0.8),
  ('/products',      'Products index',    TRUE, 0.7),
  ('/projects',      'Projects index',    TRUE, 0.7),
  ('/case-studies',  'Case studies index', TRUE, 0.7),
  ('/privacy',       'Privacy policy',    TRUE, 0.3),
  ('/terms',         'Terms of service',  TRUE, 0.3),
  ('/cookies',       'Cookie policy',     TRUE, 0.3)
ON CONFLICT (path) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. The redirect registry
--
-- `source_path` is matched exactly, case-sensitively, without its query string. The
-- reserved-prefix constraint is the important one: a redirect can never shadow the admin
-- panel, the API, authentication, an asset or a Next.js internal route, so a mistake here
-- cannot take the site's own administration offline.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS url_redirects (
  id              SERIAL      PRIMARY KEY,
  source_path     TEXT        NOT NULL UNIQUE,
  destination     TEXT        NOT NULL,
  status_code     INTEGER     NOT NULL DEFAULT 301,
  is_enabled      BOOLEAN     NOT NULL DEFAULT TRUE,
  note            TEXT        NOT NULL DEFAULT '',
  hit_count       BIGINT      NOT NULL DEFAULT 0,
  last_hit_at     TIMESTAMPTZ,
  created_by      INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  updated_by      INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT url_redirects_status_valid CHECK (status_code IN (301, 302, 307, 308)),
  CONSTRAINT url_redirects_source_shape CHECK (source_path ~ '^/[A-Za-z0-9][A-Za-z0-9/_.-]*$'),
  CONSTRAINT url_redirects_source_bounded CHECK (length(source_path) <= 200),
  -- Reserved namespaces. Spelled out rather than regex-golfed so the list is reviewable.
  CONSTRAINT url_redirects_source_not_reserved CHECK (
    source_path !~* '^/(admin|api|_next|login|logout|static|uploads|media|brand|favicon|robots\.txt|sitemap\.xml|opengraph-image|icon)(/|$)'
  ),
  -- Same-site absolute path only. No scheme, no protocol-relative form, no backslash
  -- trick, no whitespace, no control characters: every known open-redirect shape is
  -- refused by the shape rule rather than by a blocklist.
  -- No bounded repetition in this pattern: PostgreSQL's regex engine rejects a
  -- repetition count above 255, and a `{0,300}` here made every insert into this table
  -- fail with "invalid repetition count(s)" rather than enforcing anything. The length
  -- bound is a separate check below, where it belongs.
  CONSTRAINT url_redirects_destination_shape CHECK (destination ~ '^/[A-Za-z0-9/_?=&%.#:-]*$'),
  CONSTRAINT url_redirects_destination_bounded CHECK (length(destination) <= 300),
  CONSTRAINT url_redirects_destination_not_protocol_relative CHECK (destination !~ '^//'),
  CONSTRAINT url_redirects_no_self_loop CHECK (source_path <> destination),
  CONSTRAINT url_redirects_note_bounded CHECK (length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS url_redirects_enabled ON url_redirects (is_enabled) WHERE is_enabled;

-- Audit history for the registry. The admin audit log records that a redirect changed;
-- this records what it was, so a wrong edit can be read back and undone.
CREATE TABLE IF NOT EXISTS url_redirect_revisions (
  id            BIGSERIAL   PRIMARY KEY,
  redirect_id   INTEGER     REFERENCES url_redirects (id) ON DELETE SET NULL,
  source_path   TEXT        NOT NULL,
  destination   TEXT        NOT NULL,
  status_code   INTEGER     NOT NULL,
  is_enabled    BOOLEAN     NOT NULL,
  operation     TEXT        NOT NULL,
  changed_by    INTEGER     REFERENCES admins (id) ON DELETE SET NULL,
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT url_redirect_revisions_operation_valid CHECK (operation IN ('created', 'updated', 'deleted'))
);

CREATE INDEX IF NOT EXISTS url_redirect_revisions_redirect ON url_redirect_revisions (redirect_id, changed_at DESC);
