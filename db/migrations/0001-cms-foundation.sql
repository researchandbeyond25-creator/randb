-- GP-04.1 — Business CMS foundation.
--
-- Additive only. This migration creates new tables and adds columns to existing ones.
-- It drops nothing, renames nothing and rewrites no existing row. Every statement is
-- guarded so the file is safe to run against a database that already has part of it.
--
-- Three conventions run through the whole schema:
--
--   1. DRAFT AND PUBLISHED ARE DIFFERENT DATA, NOT A FLAG.
--      The live columns of a row are always the working draft. `published_snapshot`
--      holds a JSON copy of the row as it was when the owner last pressed Publish, and
--      that snapshot — never the live columns — is what the public website reads. So
--      editing a published record cannot leak unfinished work: the public site keeps
--      serving the snapshot until the owner publishes again. `published_at` records
--      when the snapshot was taken; `updated_at > published_at` means "has unpublished
--      changes", which the admin shows.
--
--   2. MEDIA IS PRIVATE UNTIL A PUBLISHED RECORD USES IT.
--      `media_assets` rows are never public in themselves. The `published_media` view
--      at the end of this file derives, from the published snapshots, exactly which
--      asset ids a public visitor may fetch. Knowing an id or a URL is not enough.
--
--   3. BILINGUAL FIELDS ARE PAIRED COLUMNS (`*_bn` / `*_en`), matching the existing
--      services, testimonials and faqs tables and the GP-02B record contracts.

-- ===========================================================================
-- 1. Media library
-- ===========================================================================

CREATE TABLE IF NOT EXISTS media_assets (
  id             SERIAL PRIMARY KEY,
  -- Object key in the private store. Shares the shape of inquiry_files.stored_name but
  -- lives under a separate `media/` namespace, so website media and confidential
  -- inquiry attachments can never collide or be enumerated from one another.
  storage_key    TEXT        UNIQUE,
  kind           TEXT        NOT NULL DEFAULT 'image'
                   CHECK (kind IN ('image', 'document', 'video')),
  -- Set only for kind = 'video': an approved external player URL. Large video is not
  -- stored in the bucket. Exactly one of storage_key / external_url is set.
  external_url   TEXT,
  original_name  TEXT        NOT NULL DEFAULT '',
  title          TEXT        NOT NULL DEFAULT '',
  alt_bn         TEXT        NOT NULL DEFAULT '',
  alt_en         TEXT        NOT NULL DEFAULT '',
  caption_bn     TEXT        NOT NULL DEFAULT '',
  caption_en     TEXT        NOT NULL DEFAULT '',
  folder         TEXT        NOT NULL DEFAULT 'general',
  mime_type      TEXT        NOT NULL DEFAULT 'application/octet-stream',
  size_bytes     BIGINT      NOT NULL DEFAULT 0,
  width          INTEGER,
  height         INTEGER,
  checksum       TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT media_assets_one_source CHECK (
    (storage_key IS NOT NULL AND external_url IS NULL)
    OR (storage_key IS NULL AND external_url IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS media_assets_folder_idx  ON media_assets (folder, created_at DESC);
CREATE INDEX IF NOT EXISTS media_assets_kind_idx    ON media_assets (kind);
CREATE INDEX IF NOT EXISTS media_assets_created_idx ON media_assets (created_at DESC);

-- ===========================================================================
-- 2. Reusable call-to-action definitions
-- ===========================================================================
--
-- One row per reusable CTA. `destination` holds a Destination value exactly as
-- src/lib/content/destinations.ts models it, so the DestinationPicker is the only way
-- a link is ever produced and the same validation applies everywhere.

CREATE TABLE IF NOT EXISTS cta_definitions (
  id          SERIAL PRIMARY KEY,
  key         TEXT        NOT NULL UNIQUE,
  intent      TEXT        NOT NULL
                CHECK (intent IN ('consultation', 'discuss-project', 'quotation', 'product-demo',
                                  'similar-project', 'whatsapp', 'explore-service', 'explore-product')),
  label_bn    TEXT        NOT NULL DEFAULT '',
  label_en    TEXT        NOT NULL DEFAULT '',
  destination JSONB       NOT NULL DEFAULT '{"kind":"none"}'::jsonb,
  variant     TEXT        NOT NULL DEFAULT 'primary'
                CHECK (variant IN ('primary', 'secondary', 'ghost', 'link')),
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 3. Service categories, and the service extensions
-- ===========================================================================

CREATE TABLE IF NOT EXISTS service_categories (
  id          SERIAL PRIMARY KEY,
  key         TEXT        NOT NULL UNIQUE,
  title_bn    TEXT        NOT NULL DEFAULT '',
  title_en    TEXT        NOT NULL DEFAULT '',
  summary_bn  TEXT        NOT NULL DEFAULT '',
  summary_en  TEXT        NOT NULL DEFAULT '',
  icon        TEXT        NOT NULL DEFAULT 'general',
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The existing services table keeps its id, its rows and its inquiry relationship.
-- Everything below is an addition.
ALTER TABLE services ADD COLUMN IF NOT EXISTS slug                TEXT;
ALTER TABLE services ADD COLUMN IF NOT EXISTS category_id         INTEGER REFERENCES service_categories(id) ON DELETE SET NULL;
ALTER TABLE services ADD COLUMN IF NOT EXISTS title_bn            TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS title_en            TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS detail_bn           TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS detail_en           TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS deliverables_bn     TEXT[]  NOT NULL DEFAULT '{}';
ALTER TABLE services ADD COLUMN IF NOT EXISTS deliverables_en     TEXT[]  NOT NULL DEFAULT '{}';
ALTER TABLE services ADD COLUMN IF NOT EXISTS cover_media_id      INTEGER REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE services ADD COLUMN IF NOT EXISTS related_service_ids INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE services ADD COLUMN IF NOT EXISTS is_featured         BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE services ADD COLUMN IF NOT EXISTS primary_cta_id      INTEGER REFERENCES cta_definitions(id) ON DELETE SET NULL;
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_title_bn        TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_title_en        TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_description_bn  TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_description_en  TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_canonical       TEXT    NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_og_media_id     INTEGER REFERENCES media_assets(id) ON DELETE SET NULL;
ALTER TABLE services ADD COLUMN IF NOT EXISTS seo_noindex         BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE services ADD COLUMN IF NOT EXISTS published_at        TIMESTAMPTZ;
ALTER TABLE services ADD COLUMN IF NOT EXISTS published_snapshot  JSONB;

-- Existing services are already live on the website through `is_active`. Give each a
-- slug derived from its title so the new detail routes work, without touching any
-- other value. Collisions get the id appended.
UPDATE services
   SET slug = CASE
                WHEN regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g') ~ '^-*$'
                  THEN 'service-' || id
                ELSE trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')) || '-' || id
              END
 WHERE slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS services_slug_key ON services (slug) WHERE slug IS NOT NULL;

-- Services keep `is_active` as their publication switch: it is what decides public
-- visibility today, and changing that would alter live behaviour and the existing
-- inquiry relationship. What is new is the snapshot. The public site reads the
-- snapshot, so an edit to a live service no longer reaches visitors until it is
-- published — and to make sure nothing currently on the website disappears the moment
-- this migration runs, every existing service gets a snapshot of exactly its current
-- values. The public output is byte-for-byte what it was before.
UPDATE services SET
  title_bn = CASE WHEN title_bn = '' THEN title ELSE title_bn END,
  title_en = CASE WHEN title_en = '' THEN title ELSE title_en END
WHERE title_bn = '' OR title_en = '';

UPDATE services s SET
  published_at = COALESCE(s.published_at, s.updated_at, now()),
  published_snapshot = to_jsonb(s) - 'published_snapshot'
WHERE s.published_snapshot IS NULL;

-- ===========================================================================
-- 4. Products
-- ===========================================================================

CREATE TABLE IF NOT EXISTS products (
  id                 SERIAL PRIMARY KEY,
  slug               TEXT        NOT NULL UNIQUE,
  name_bn            TEXT        NOT NULL DEFAULT '',
  name_en            TEXT        NOT NULL DEFAULT '',
  tagline_bn         TEXT        NOT NULL DEFAULT '',
  tagline_en         TEXT        NOT NULL DEFAULT '',
  description_bn     TEXT        NOT NULL DEFAULT '',
  description_en     TEXT        NOT NULL DEFAULT '',
  category           TEXT        NOT NULL DEFAULT '',
  logo_media_id      INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  cover_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  gallery_media_ids  INTEGER[]   NOT NULL DEFAULT '{}',
  demo_video_media_id INTEGER    REFERENCES media_assets(id) ON DELETE SET NULL,
  features_bn        TEXT[]      NOT NULL DEFAULT '{}',
  features_en        TEXT[]      NOT NULL DEFAULT '{}',
  benefits_bn        TEXT[]      NOT NULL DEFAULT '{}',
  benefits_en        TEXT[]      NOT NULL DEFAULT '{}',
  tech_stack         TEXT[]      NOT NULL DEFAULT '{}',
  availability       TEXT        NOT NULL DEFAULT 'available'
                       CHECK (availability IN ('available', 'beta', 'coming-soon', 'retired')),
  pricing_model      TEXT        NOT NULL DEFAULT 'custom-quote'
                       CHECK (pricing_model IN ('free', 'one-time', 'subscription', 'custom-quote')),
  -- False hides the price entirely and makes the CTA ask for a quotation. GP-04 sells
  -- nothing: there is no checkout, no billing and no subscription processing.
  price_visible      BOOLEAN     NOT NULL DEFAULT FALSE,
  price_label_bn     TEXT        NOT NULL DEFAULT '',
  price_label_en     TEXT        NOT NULL DEFAULT '',
  demo_url           TEXT,
  website_url        TEXT,
  primary_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  secondary_cta_id   INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  related_product_ids INTEGER[]  NOT NULL DEFAULT '{}',
  related_service_ids INTEGER[]  NOT NULL DEFAULT '{}',
  seo_title_bn       TEXT        NOT NULL DEFAULT '',
  seo_title_en       TEXT        NOT NULL DEFAULT '',
  seo_description_bn TEXT        NOT NULL DEFAULT '',
  seo_description_en TEXT        NOT NULL DEFAULT '',
  seo_canonical      TEXT        NOT NULL DEFAULT '',
  seo_og_media_id    INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  seo_noindex        BOOLEAN     NOT NULL DEFAULT FALSE,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  is_featured        BOOLEAN     NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS products_status_idx ON products (status, sort_order, id);

-- ===========================================================================
-- 5. Projects
-- ===========================================================================

CREATE TABLE IF NOT EXISTS projects (
  id                 SERIAL PRIMARY KEY,
  slug               TEXT        NOT NULL UNIQUE,
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  summary_bn         TEXT        NOT NULL DEFAULT '',
  summary_en         TEXT        NOT NULL DEFAULT '',
  category           TEXT        NOT NULL DEFAULT 'software'
                       CHECK (category IN ('website', 'software', 'research', 'data-analysis',
                                           'ai-ml', 'automation', 'digital-solution')),
  -- Confidentiality: client_name is resolved into public output ONLY when
  -- client_permission is true. The resolver nulls it otherwise, so a presentation
  -- component never receives a name the record did not permit.
  client_name        TEXT,
  client_permission  BOOLEAN     NOT NULL DEFAULT FALSE,
  sector_bn          TEXT        NOT NULL DEFAULT '',
  sector_en          TEXT        NOT NULL DEFAULT '',
  completed_on       DATE,
  cover_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  gallery_media_ids  INTEGER[]   NOT NULL DEFAULT '{}',
  video_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  tech_tags          TEXT[]      NOT NULL DEFAULT '{}',
  live_url           TEXT,
  related_service_ids INTEGER[]  NOT NULL DEFAULT '{}',
  related_product_ids INTEGER[]  NOT NULL DEFAULT '{}',
  overview_bn        TEXT        NOT NULL DEFAULT '',
  overview_en        TEXT        NOT NULL DEFAULT '',
  requirement_bn     TEXT        NOT NULL DEFAULT '',
  requirement_en     TEXT        NOT NULL DEFAULT '',
  challenge_bn       TEXT        NOT NULL DEFAULT '',
  challenge_en       TEXT        NOT NULL DEFAULT '',
  approach_bn        TEXT        NOT NULL DEFAULT '',
  approach_en        TEXT        NOT NULL DEFAULT '',
  solution_bn        TEXT        NOT NULL DEFAULT '',
  solution_en        TEXT        NOT NULL DEFAULT '',
  deliverables_bn    TEXT[]      NOT NULL DEFAULT '{}',
  deliverables_en    TEXT[]      NOT NULL DEFAULT '{}',
  -- [{label, value}]. Only figures the owner can evidence.
  results            JSONB       NOT NULL DEFAULT '[]'::jsonb,
  results_verified   BOOLEAN     NOT NULL DEFAULT FALSE,
  seo_title_bn       TEXT        NOT NULL DEFAULT '',
  seo_title_en       TEXT        NOT NULL DEFAULT '',
  seo_description_bn TEXT        NOT NULL DEFAULT '',
  seo_description_en TEXT        NOT NULL DEFAULT '',
  seo_canonical      TEXT        NOT NULL DEFAULT '',
  seo_og_media_id    INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  seo_noindex        BOOLEAN     NOT NULL DEFAULT FALSE,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  is_featured        BOOLEAN     NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A name may only be stored alongside an explicit permission flag; the flag alone is
  -- what the resolver trusts, and this keeps the two from drifting apart in the data.
  CONSTRAINT projects_client_permission CHECK (client_permission = FALSE OR client_name IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS projects_status_idx   ON projects (status, sort_order, id);
CREATE INDEX IF NOT EXISTS projects_category_idx ON projects (category);

-- ===========================================================================
-- 6. Case studies
-- ===========================================================================
--
-- A case study either narrates an existing project (project_id set) or stands alone.
-- When it references a project it stores only the narrative and the outcomes: title,
-- summary, client, sector, cover and tech tags are read from the project, so the two
-- cannot drift into separate accounts of the same engagement.

CREATE TABLE IF NOT EXISTS case_studies (
  id                 SERIAL PRIMARY KEY,
  slug               TEXT        NOT NULL UNIQUE,
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  summary_bn         TEXT        NOT NULL DEFAULT '',
  summary_en         TEXT        NOT NULL DEFAULT '',
  project_id         INTEGER     REFERENCES projects(id) ON DELETE SET NULL,
  problem_bn         TEXT        NOT NULL DEFAULT '',
  problem_en         TEXT        NOT NULL DEFAULT '',
  methodology_bn     TEXT        NOT NULL DEFAULT '',
  methodology_en     TEXT        NOT NULL DEFAULT '',
  solution_bn        TEXT        NOT NULL DEFAULT '',
  solution_en        TEXT        NOT NULL DEFAULT '',
  implementation_bn  TEXT        NOT NULL DEFAULT '',
  implementation_en  TEXT        NOT NULL DEFAULT '',
  outcomes           JSONB       NOT NULL DEFAULT '[]'::jsonb,
  outcomes_verified  BOOLEAN     NOT NULL DEFAULT FALSE,
  evidence_note_bn   TEXT        NOT NULL DEFAULT '',
  evidence_note_en   TEXT        NOT NULL DEFAULT '',
  cover_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  visual_media_ids   INTEGER[]   NOT NULL DEFAULT '{}',
  related_project_ids INTEGER[]  NOT NULL DEFAULT '{}',
  related_service_ids INTEGER[]  NOT NULL DEFAULT '{}',
  primary_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  seo_title_bn       TEXT        NOT NULL DEFAULT '',
  seo_title_en       TEXT        NOT NULL DEFAULT '',
  seo_description_bn TEXT        NOT NULL DEFAULT '',
  seo_description_en TEXT        NOT NULL DEFAULT '',
  seo_canonical      TEXT        NOT NULL DEFAULT '',
  seo_og_media_id    INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  seo_noindex        BOOLEAN     NOT NULL DEFAULT FALSE,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  is_featured        BOOLEAN     NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS case_studies_status_idx  ON case_studies (status, sort_order, id);
CREATE INDEX IF NOT EXISTS case_studies_project_idx ON case_studies (project_id);

-- ===========================================================================
-- 7. Industries
-- ===========================================================================

CREATE TABLE IF NOT EXISTS industries (
  id                 SERIAL PRIMARY KEY,
  slug               TEXT        NOT NULL UNIQUE,
  name_bn            TEXT        NOT NULL DEFAULT '',
  name_en            TEXT        NOT NULL DEFAULT '',
  summary_bn         TEXT        NOT NULL DEFAULT '',
  summary_en         TEXT        NOT NULL DEFAULT '',
  icon               TEXT        NOT NULL DEFAULT 'general',
  needs_bn           TEXT[]      NOT NULL DEFAULT '{}',
  needs_en           TEXT[]      NOT NULL DEFAULT '{}',
  cover_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  related_service_ids INTEGER[]  NOT NULL DEFAULT '{}',
  related_project_ids INTEGER[]  NOT NULL DEFAULT '{}',
  primary_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  is_featured        BOOLEAN     NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS industries_status_idx ON industries (status, sort_order, id);

-- ===========================================================================
-- 8. Technology groups and technologies
-- ===========================================================================

CREATE TABLE IF NOT EXISTS technology_groups (
  id                 SERIAL PRIMARY KEY,
  key                TEXT        NOT NULL UNIQUE,
  name_bn            TEXT        NOT NULL DEFAULT '',
  name_en            TEXT        NOT NULL DEFAULT '',
  -- What the team uses these tools FOR. Never a partnership or certification claim.
  summary_bn         TEXT        NOT NULL DEFAULT '',
  summary_en         TEXT        NOT NULL DEFAULT '',
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS technologies (
  id             SERIAL PRIMARY KEY,
  group_id       INTEGER     NOT NULL REFERENCES technology_groups(id) ON DELETE CASCADE,
  name           TEXT        NOT NULL,
  -- A logo is only ever stored where the owner holds the right to display the mark.
  logo_media_id  INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  description_bn TEXT        NOT NULL DEFAULT '',
  description_en TEXT        NOT NULL DEFAULT '',
  sort_order     INTEGER     NOT NULL DEFAULT 0,
  is_featured    BOOLEAN     NOT NULL DEFAULT FALSE,
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS technologies_group_idx ON technologies (group_id, sort_order, id);

-- ===========================================================================
-- 9. Why us
-- ===========================================================================

CREATE TABLE IF NOT EXISTS why_us_points (
  id                 SERIAL PRIMARY KEY,
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  text_bn            TEXT        NOT NULL DEFAULT '',
  text_en            TEXT        NOT NULL DEFAULT '',
  icon               TEXT        NOT NULL DEFAULT 'general',
  media_id           INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 10. Team
-- ===========================================================================

CREATE TABLE IF NOT EXISTS team_members (
  id                 SERIAL PRIMARY KEY,
  name               TEXT        NOT NULL DEFAULT '',
  role_bn            TEXT        NOT NULL DEFAULT '',
  role_en            TEXT        NOT NULL DEFAULT '',
  bio_bn             TEXT        NOT NULL DEFAULT '',
  bio_en             TEXT        NOT NULL DEFAULT '',
  expertise_bn       TEXT[]      NOT NULL DEFAULT '{}',
  expertise_en       TEXT[]      NOT NULL DEFAULT '{}',
  qualifications_bn  TEXT[]      NOT NULL DEFAULT '{}',
  qualifications_en  TEXT[]      NOT NULL DEFAULT '{}',
  photo_media_id     INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  -- [{label, href}] — approved professional links only.
  links              JSONB       NOT NULL DEFAULT '[]'::jsonb,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 11. Capabilities (the three business pillars)
-- ===========================================================================

CREATE TABLE IF NOT EXISTS capabilities (
  id                 SERIAL PRIMARY KEY,
  pillar             TEXT        NOT NULL
                       CHECK (pillar IN ('research', 'intelligence', 'technology')),
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  summary_bn         TEXT        NOT NULL DEFAULT '',
  summary_en         TEXT        NOT NULL DEFAULT '',
  icon               TEXT        NOT NULL DEFAULT 'general',
  destination        JSONB       NOT NULL DEFAULT '{"kind":"none"}'::jsonb,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 12. Announcement bar
-- ===========================================================================

CREATE TABLE IF NOT EXISTS announcements (
  id                 SERIAL PRIMARY KEY,
  message_bn         TEXT        NOT NULL DEFAULT '',
  message_en         TEXT        NOT NULL DEFAULT '',
  cta_id             INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  starts_at          TIMESTAMPTZ,
  ends_at            TIMESTAMPTZ,
  dismissible        BOOLEAN     NOT NULL DEFAULT TRUE,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 13. Hero, navigation, footer
-- ===========================================================================
--
-- Singletons are a single row pinned to id = 1, created here so the editors never have
-- to handle "no row yet".

CREATE TABLE IF NOT EXISTS hero_content (
  id                 INTEGER     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  headline_bn        TEXT        NOT NULL DEFAULT '',
  headline_en        TEXT        NOT NULL DEFAULT '',
  strapline_bn       TEXT        NOT NULL DEFAULT '',
  strapline_en       TEXT        NOT NULL DEFAULT '',
  description_bn     TEXT        NOT NULL DEFAULT '',
  description_en     TEXT        NOT NULL DEFAULT '',
  -- [{key, title_bn, title_en, summary_bn, summary_en}] for the three pillars.
  pillars            JSONB       NOT NULL DEFAULT '[]'::jsonb,
  media_id           INTEGER     REFERENCES media_assets(id) ON DELETE SET NULL,
  layout_variant     TEXT        NOT NULL DEFAULT 'default',
  primary_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  secondary_cta_id   INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO hero_content (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS nav_items (
  id          SERIAL PRIMARY KEY,
  location    TEXT        NOT NULL DEFAULT 'header'
                CHECK (location IN ('header', 'footer', 'legal')),
  parent_id   INTEGER     REFERENCES nav_items(id) ON DELETE CASCADE,
  label_bn    TEXT        NOT NULL DEFAULT '',
  label_en    TEXT        NOT NULL DEFAULT '',
  destination JSONB       NOT NULL DEFAULT '{"kind":"none"}'::jsonb,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_visible  BOOLEAN     NOT NULL DEFAULT TRUE,
  status      TEXT        NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'published', 'archived')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nav_items_location_idx ON nav_items (location, sort_order, id);

CREATE TABLE IF NOT EXISTS footer_config (
  id                 INTEGER     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tagline_bn         TEXT        NOT NULL DEFAULT '',
  tagline_en         TEXT        NOT NULL DEFAULT '',
  closing_title_bn   TEXT        NOT NULL DEFAULT '',
  closing_title_en   TEXT        NOT NULL DEFAULT '',
  closing_lead_bn    TEXT        NOT NULL DEFAULT '',
  closing_lead_en    TEXT        NOT NULL DEFAULT '',
  closing_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  copyright_bn       TEXT        NOT NULL DEFAULT '',
  copyright_en       TEXT        NOT NULL DEFAULT '',
  -- [{label, href}] — business identity and contact live in `settings`, which stays the
  -- single source for them; this table never duplicates those values.
  social_links       JSONB       NOT NULL DEFAULT '[]'::jsonb,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO footer_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- The final call-to-action band at the foot of the homepage.
CREATE TABLE IF NOT EXISTS final_cta (
  id                 INTEGER     PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  lead_bn            TEXT        NOT NULL DEFAULT '',
  lead_en            TEXT        NOT NULL DEFAULT '',
  primary_cta_id     INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  secondary_cta_id   INTEGER     REFERENCES cta_definitions(id) ON DELETE SET NULL,
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO final_cta (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ===========================================================================
-- 14. Homepage page builder
-- ===========================================================================
--
-- `homepage_sections` rows ARE the draft. Publishing serialises every row into the
-- single `page_publications` snapshot, and the public homepage reads only that
-- snapshot. One source of truth for the draft, one for what visitors see.
--
-- The set of section keys is NOT defined here. src/lib/content/sections.ts stays the
-- only registry of section types; this table stores configuration for keys that
-- registry already knows, which is why there is no second registry to keep in step.

CREATE TABLE IF NOT EXISTS homepage_sections (
  key               TEXT        PRIMARY KEY,
  enabled           BOOLEAN     NOT NULL DEFAULT TRUE,
  sort_order        INTEGER     NOT NULL DEFAULT 0,
  variant           TEXT        NOT NULL DEFAULT '',
  heading_kicker_bn TEXT        NOT NULL DEFAULT '',
  heading_kicker_en TEXT        NOT NULL DEFAULT '',
  heading_title_bn  TEXT        NOT NULL DEFAULT '',
  heading_title_en  TEXT        NOT NULL DEFAULT '',
  heading_lead_bn   TEXT        NOT NULL DEFAULT '',
  heading_lead_en   TEXT        NOT NULL DEFAULT '',
  -- Layout, appearance, spacing, responsive and data-source settings. Only keys the
  -- matching frontend component actually implements are ever written here; the admin
  -- offers no free-text CSS, no HTML and no script.
  props             JSONB       NOT NULL DEFAULT '{}'::jsonb,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS page_publications (
  page         TEXT        PRIMARY KEY,
  snapshot     JSONB       NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by INTEGER     REFERENCES admins(id) ON DELETE SET NULL
);

-- ===========================================================================
-- 15. Published media
-- ===========================================================================
--
-- Which media ids a public visitor is allowed to fetch, derived from what is actually
-- published. A media asset is not public because someone guessed its id or kept an old
-- URL: it is public only while a published record still points at it.
--
-- Reads the published SNAPSHOT, not the live columns, so swapping an image on a draft
-- does not make the new image public before the record is published, and does not
-- revoke the old one while visitors are still being served it.

CREATE OR REPLACE VIEW published_media AS
  WITH ids AS (
    -- single-reference columns, from each table's published snapshot
    SELECT (published_snapshot ->> 'cover_media_id')::int      AS media_id FROM products      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'logo_media_id')::int        FROM products      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'demo_video_media_id')::int  FROM products      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'seo_og_media_id')::int      FROM products      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'cover_media_id')::int       FROM projects      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'video_media_id')::int       FROM projects      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'seo_og_media_id')::int      FROM projects      WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'cover_media_id')::int       FROM case_studies  WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'seo_og_media_id')::int      FROM case_studies  WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'cover_media_id')::int       FROM industries    WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'media_id')::int             FROM why_us_points WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'photo_media_id')::int       FROM team_members  WHERE status = 'published' AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'media_id')::int             FROM hero_content  WHERE published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'cover_media_id')::int       FROM services      WHERE is_active AND published_snapshot IS NOT NULL
    UNION ALL SELECT (published_snapshot ->> 'seo_og_media_id')::int      FROM services      WHERE is_active AND published_snapshot IS NOT NULL

    -- array columns
    UNION ALL SELECT jsonb_array_elements_text(published_snapshot -> 'gallery_media_ids')::int FROM products     WHERE status = 'published' AND jsonb_typeof(published_snapshot -> 'gallery_media_ids') = 'array'
    UNION ALL SELECT jsonb_array_elements_text(published_snapshot -> 'gallery_media_ids')::int FROM projects     WHERE status = 'published' AND jsonb_typeof(published_snapshot -> 'gallery_media_ids') = 'array'
    UNION ALL SELECT jsonb_array_elements_text(published_snapshot -> 'visual_media_ids')::int  FROM case_studies WHERE status = 'published' AND jsonb_typeof(published_snapshot -> 'visual_media_ids') = 'array'

    -- technology logos follow their group's publication state
    UNION ALL
      SELECT t.logo_media_id
        FROM technologies t
        JOIN technology_groups g ON g.id = t.group_id
       WHERE t.is_active AND g.status = 'published' AND g.published_snapshot IS NOT NULL
  )
  SELECT DISTINCT media_id FROM ids WHERE media_id IS NOT NULL;

-- Every reference to a media asset from any LIVE row, for the library's usage column
-- and for reference-aware deletion. Deliberately covers drafts too: deleting an asset a
-- draft still points at would silently break that draft.
CREATE OR REPLACE VIEW media_usage AS
  WITH refs AS (
    SELECT cover_media_id AS media_id, 'product'::text AS entity, id AS entity_id, 'cover'::text AS field FROM products WHERE cover_media_id IS NOT NULL
    UNION ALL SELECT logo_media_id,       'product',     id, 'logo'       FROM products      WHERE logo_media_id IS NOT NULL
    UNION ALL SELECT demo_video_media_id, 'product',     id, 'demo video' FROM products      WHERE demo_video_media_id IS NOT NULL
    UNION ALL SELECT seo_og_media_id,     'product',     id, 'social image' FROM products    WHERE seo_og_media_id IS NOT NULL
    UNION ALL SELECT unnest(gallery_media_ids), 'product', id, 'gallery'  FROM products
    UNION ALL SELECT cover_media_id,      'project',     id, 'cover'      FROM projects      WHERE cover_media_id IS NOT NULL
    UNION ALL SELECT video_media_id,      'project',     id, 'video'      FROM projects      WHERE video_media_id IS NOT NULL
    UNION ALL SELECT seo_og_media_id,     'project',     id, 'social image' FROM projects    WHERE seo_og_media_id IS NOT NULL
    UNION ALL SELECT unnest(gallery_media_ids), 'project', id, 'gallery'  FROM projects
    UNION ALL SELECT cover_media_id,      'case study',  id, 'cover'      FROM case_studies  WHERE cover_media_id IS NOT NULL
    UNION ALL SELECT seo_og_media_id,     'case study',  id, 'social image' FROM case_studies WHERE seo_og_media_id IS NOT NULL
    UNION ALL SELECT unnest(visual_media_ids), 'case study', id, 'visual' FROM case_studies
    UNION ALL SELECT cover_media_id,      'industry',    id, 'cover'      FROM industries    WHERE cover_media_id IS NOT NULL
    UNION ALL SELECT media_id,            'why us',      id, 'image'      FROM why_us_points WHERE media_id IS NOT NULL
    UNION ALL SELECT photo_media_id,      'team member', id, 'photo'      FROM team_members  WHERE photo_media_id IS NOT NULL
    UNION ALL SELECT logo_media_id,       'technology',  id, 'logo'       FROM technologies  WHERE logo_media_id IS NOT NULL
    UNION ALL SELECT cover_media_id,      'service',     id, 'cover'      FROM services      WHERE cover_media_id IS NOT NULL
    UNION ALL SELECT seo_og_media_id,     'service',     id, 'social image' FROM services    WHERE seo_og_media_id IS NOT NULL
    UNION ALL SELECT media_id,            'hero',        id, 'image'      FROM hero_content  WHERE media_id IS NOT NULL
  )
  SELECT media_id, entity, entity_id, field FROM refs;
