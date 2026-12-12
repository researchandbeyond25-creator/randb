-- ===========================================================================
-- 0003 — Responsive renditions for website images
--
-- GP-04A FIX-02. Website images are now decoded, stripped of metadata and re-encoded
-- on upload, and smaller renditions are produced alongside the stored image so a phone
-- is not sent a 2400 px file to display in a 360 px card.
--
-- The renditions are recorded here rather than inferred from a filename convention,
-- because a convention would have the delivery route guess at objects that may not
-- exist and issue a storage lookup per guess. One JSONB column answers "which widths
-- does this asset have, and under which key" in the row that is already being read.
--
-- Shape: [{ "w": 480, "h": 270, "key": "media/products/ab12…-480w.webp", "bytes": 18244 }]
--
-- Additive only: one nullable-by-default column on one table, with a default that makes
-- every existing row valid without a backfill. No view depends on `media_assets.*`, so
-- adding a column cannot change what `published_media` or `media_usage` return. Assets
-- uploaded before this migration keep an empty array and are served exactly as before,
-- which is why no backfill is attempted: re-encoding an owner's existing files is a
-- content change, and content changes are the owner's to make.
-- ===========================================================================

ALTER TABLE media_assets
  ADD COLUMN IF NOT EXISTS derivatives JSONB NOT NULL DEFAULT '[]'::jsonb;

-- A rendition list is an array. Anything else means something wrote the column by hand.
ALTER TABLE media_assets
  DROP CONSTRAINT IF EXISTS media_assets_derivatives_is_array;

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_derivatives_is_array
  CHECK (jsonb_typeof(derivatives) = 'array');
