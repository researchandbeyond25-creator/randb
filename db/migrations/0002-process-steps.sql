-- ===========================================================================
-- 0002 — Process steps become owner content
--
-- GP-04A FIX-04. The "How it works" steps were the last section whose wording was
-- compiled into the application: they lived in `src/lib/i18n.ts`, so changing a single
-- word meant a code change and a deployment. Every other section of the homepage is
-- owner-editable, and this one is the section a prospect reads before deciding whether
-- to enquire, so it is the last place that should need a developer.
--
-- The table is a deliberate copy of `why_us_points`: same bilingual pair, same
-- publication lifecycle, same ordering. That is the point — it joins the existing
-- entity architecture rather than adding a second one, so the generic list screen, the
-- generic editor, the draft/published snapshot rule, the preview and the publish
-- controls all apply to it without a line of new admin code.
--
-- Additive only: it creates one table and seeds it. Nothing existing is altered or
-- dropped, so the migration is safe to apply to a database that is already serving.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS process_steps (
  id                 SERIAL PRIMARY KEY,
  title_bn           TEXT        NOT NULL DEFAULT '',
  title_en           TEXT        NOT NULL DEFAULT '',
  text_bn            TEXT        NOT NULL DEFAULT '',
  text_en            TEXT        NOT NULL DEFAULT '',
  status             TEXT        NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'archived')),
  sort_order         INTEGER     NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  published_snapshot JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS process_steps_published_idx
  ON process_steps (status, sort_order)
  WHERE status = 'published';

-- ---------------------------------------------------------------------------
-- The approved wording, carried over verbatim as the initial configuration.
--
-- Seeded as published, with the snapshot filled, so the public page shows exactly what
-- it showed before this migration ran. The owner can then edit it like any other
-- record; nothing about the live page changes until they publish a change.
--
-- Guarded on emptiness rather than on each row: re-running must not resurrect a step
-- the owner has since deleted, which a per-row ON CONFLICT would do.
-- ---------------------------------------------------------------------------

INSERT INTO process_steps (title_bn, title_en, text_bn, text_en, sort_order, status, published_at)
SELECT v.title_bn, v.title_en, v.text_bn, v.text_en, v.sort_order, 'published', now()
  FROM (
    VALUES
      (
        'রিকোয়ারমেন্ট পাঠান',
        'Send your requirement',
        'ফর্মে প্রজেক্টের ধরন, বাজেট, ডেডলাইন ও সংক্ষিপ্ত বিবরণ লিখুন। সংবেদনশীল তথ্য বাদ দিন।',
        'Tell us the project type, budget, deadline and a short description in the form. Leave out sensitive details.',
        1
      ),
      (
        'আলোচনা ও কোটেশন',
        'Discussion and quotation',
        'আমরা রিকোয়ারমেন্ট রিভিউ করে যোগাযোগ করি এবং কাজের স্কোপ, মূল্য ও টাইমলাইন জানাই।',
        'We review the requirement, get in touch and tell you the scope, price and timeline.',
        2
      ),
      (
        'কাজ শুরু',
        'Start the work',
        'কাজের পরিধি ও শর্তে উভয় পক্ষ সম্মত হলে কাজ শুরু হয়।',
        'Work starts when both parties agree on the scope and terms.',
        3
      ),
      (
        'ডেলিভারি ও সংশোধন',
        'Delivery and revisions',
        'ডেলিভারি ও সংশোধনের পরিধি প্রজেক্টের চুক্তিতে ঠিক করুন।',
        'The project agreement defines the deliverables and any revisions.',
        4
      )
  ) AS v(title_bn, title_en, text_bn, text_en, sort_order)
 WHERE NOT EXISTS (SELECT 1 FROM process_steps);

-- The snapshot is what the public reader returns, so it has to match the seeded row.
-- Built from the row itself rather than repeated by hand, which keeps the two identical
-- and means the same expression stays correct if a column is added later.
UPDATE process_steps
   SET published_snapshot = to_jsonb(process_steps) - 'published_snapshot'
 WHERE status = 'published' AND published_snapshot IS NULL;
