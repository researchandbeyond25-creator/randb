import { query, queryOne } from '../db';
import { unpublishedChangesSql } from './publish';
import { readFields } from './records';
import type { Field, FieldGroup } from './schema';

/**
 * GP-04 — the one-of-a-kind screens: hero, footer and the closing call to action.
 *
 * Each of these is a single row, not a collection, so they get their own screens
 * rather than a list. They are described here with the same `Field` vocabulary the
 * collection entities use, and saved through the same parser, so the hero's ALT text
 * rule and a product's ALT text rule cannot drift apart.
 *
 * Navigation is not here: it is a list of rows with a parent, so it has its own screen.
 */

export type SingletonDef = {
  key: string;
  table: 'hero_content' | 'footer_config' | 'final_cta';
  path: string;
  title: string;
  description: string;
  /** Whether this row carries the draft/published snapshot pair. */
  publishable: boolean;
  groups: FieldGroup[];
};

export const HERO: SingletonDef = {
  key: 'hero',
  table: 'hero_content',
  path: '/admin/pages/hero',
  title: 'Hero',
  description: 'The first thing a visitor reads, at the top of both homepages.',
  publishable: true,
  groups: [
    {
      title: 'Headline',
      description: 'Leave a language empty to show the other one on both pages.',
      fields: [
        { type: 'text', name: 'strapline', label: 'Eyebrow line', bilingual: true, max: 80 },
        { type: 'text', name: 'headline', label: 'Headline', bilingual: true, max: 140 },
        { type: 'textarea', name: 'description', label: 'Supporting paragraph', bilingual: true, rows: 3, max: 320 },
      ],
    },
    {
      title: 'Buttons',
      description: 'Both are optional. A button with no destination is not shown at all, rather than shown dead.',
      fields: [
        { type: 'cta', name: 'primary_cta_id', label: 'Main button' },
        { type: 'cta', name: 'secondary_cta_id', label: 'Second button' },
      ],
    },
    {
      title: 'Image',
      fields: [{ type: 'media', name: 'media_id', label: 'Hero image', accept: 'image' }],
    },
  ],
};

export const FOOTER: SingletonDef = {
  key: 'footer',
  table: 'footer_config',
  path: '/admin/pages/footer',
  title: 'Footer',
  description:
    'The closing block and the footer, on every page. The business name, address, phone number and email come from Settings and are not repeated here.',
  publishable: true,
  groups: [
    {
      title: 'Closing block',
      description: 'The last thing above the footer.',
      fields: [
        { type: 'text', name: 'closing_title', label: 'Closing heading', bilingual: true, max: 140 },
        { type: 'textarea', name: 'closing_lead', label: 'Closing paragraph', bilingual: true, rows: 2, max: 300 },
        { type: 'cta', name: 'closing_cta_id', label: 'Closing button' },
      ],
    },
    {
      title: 'Footer',
      fields: [
        { type: 'text', name: 'tagline', label: 'Tagline', bilingual: true, max: 160 },
        { type: 'text', name: 'copyright', label: 'Copyright line', bilingual: true, max: 160 },
        {
          type: 'links',
          name: 'social_links',
          label: 'Social links',
          hint: 'One per line, as Label|https://… — only https, mailto and tel addresses are accepted.',
        },
      ],
    },
  ],
};

export const FINAL_CTA: SingletonDef = {
  key: 'final-cta',
  table: 'final_cta',
  path: '/admin/pages/final-cta',
  title: 'Closing call to action',
  description: 'The conversion block near the bottom of the homepage.',
  publishable: true,
  groups: [
    {
      title: 'Wording',
      fields: [
        { type: 'text', name: 'title', label: 'Heading', bilingual: true, max: 140 },
        { type: 'textarea', name: 'lead', label: 'Paragraph', bilingual: true, rows: 2, max: 300 },
      ],
    },
    {
      title: 'Buttons',
      fields: [
        { type: 'cta', name: 'primary_cta_id', label: 'Main button' },
        { type: 'cta', name: 'secondary_cta_id', label: 'Second button' },
      ],
    },
  ],
};

export const SINGLETONS: SingletonDef[] = [HERO, FOOTER, FINAL_CTA];

export function singletonByKey(key: string): SingletonDef | undefined {
  return SINGLETONS.find((s) => s.key === key);
}

export function singletonFields(def: SingletonDef): Field[] {
  return def.groups.flatMap((g) => g.fields);
}

/** The draft row, creating it on first read so the form always has something to show. */
export async function getSingleton(def: SingletonDef): Promise<Record<string, unknown>> {
  const existing = await queryOne<Record<string, unknown>>(`SELECT * FROM ${def.table} WHERE id = 1`);
  if (existing) return existing;
  await query(`INSERT INTO ${def.table} (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
  const created = await queryOne<Record<string, unknown>>(`SELECT * FROM ${def.table} WHERE id = 1`);
  return created ?? {};
}

export type SaveSingletonResult = { ok: true } | { ok: false; errors: Record<string, string> };

export async function saveSingleton(def: SingletonDef, fd: FormData): Promise<SaveSingletonResult> {
  const { columns, errors } = readFields(singletonFields(def), fd);
  if (Object.keys(errors).length) return { ok: false, errors };

  await query(`INSERT INTO ${def.table} (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
  const assignments = columns.map((c, i) => `${c.name} = $${i + 1}`).join(', ');
  await query(
    `UPDATE ${def.table} SET ${assignments}, updated_at = now() WHERE id = 1`,
    columns.map((c) => c.value),
  );
  return { ok: true };
}

/**
 * Publishing a singleton.
 *
 * `final_cta` carries a `status` column because the homepage section can be turned
 * off entirely; the hero and the footer cannot be turned off, so they have no status
 * and publication is purely "is there a snapshot". Either way the snapshot is what the
 * public reads, and `to_jsonb(t) - 'published_snapshot'` keeps a publish from nesting
 * the previous one.
 */
export async function publishSingleton(def: SingletonDef): Promise<void> {
  await query(`INSERT INTO ${def.table} (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
  const statusSet = def.table === 'final_cta' ? "status = 'published'," : '';
  await query(
    `UPDATE ${def.table} AS t
        SET ${statusSet}
            published_at = now(),
            published_snapshot = to_jsonb(t) - 'published_snapshot'
      WHERE t.id = 1`,
  );
}

export async function unpublishSingleton(def: SingletonDef): Promise<void> {
  const statusSet = def.table === 'final_cta' ? "status = 'draft'," : '';
  await query(
    `UPDATE ${def.table} SET ${statusSet} published_at = NULL, published_snapshot = NULL WHERE id = 1`,
  );
}

/** What the public site reads. Null until the owner has published once. */
export async function publishedSingleton<T>(table: SingletonDef['table']): Promise<T | null> {
  const row = await queryOne<{ published_snapshot: T | null }>(
    `SELECT published_snapshot FROM ${table} WHERE id = 1`,
  );
  return row?.published_snapshot ?? null;
}

/** Draft, published, or published with unpublished edits — derived, never stored. */
export async function singletonState(
  def: SingletonDef,
): Promise<'empty' | 'draft' | 'published' | 'published-with-changes'> {
  const row = await queryOne<{
    published_at: Date | null;
    published_snapshot: unknown;
    has_unpublished_changes: boolean;
  }>(
    `SELECT t.published_at, t.published_snapshot, ${unpublishedChangesSql('t')} AS has_unpublished_changes
       FROM ${def.table} AS t WHERE t.id = 1`,
  );
  if (!row) return 'empty';
  if (!row.published_at || row.published_snapshot === null) return 'draft';
  // Compared against the snapshot itself, not against the clock: see unpublishedChangesSql.
  return row.has_unpublished_changes ? 'published-with-changes' : 'published';
}
