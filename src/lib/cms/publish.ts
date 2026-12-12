import { query, queryOne } from '../db';

/**
 * GP-04 — the publication lifecycle, in one place.
 *
 * The rule the whole CMS is built on: **a row's live columns are the draft, and
 * `published_snapshot` is what the public website reads.** Nothing else distinguishes
 * them. That single decision is what makes the brief's requirement real — "editing a
 * published record must not expose unfinished changes" — because an edit writes the
 * live columns and the snapshot is untouched until the owner presses Publish.
 *
 * Consequences worth stating, because they are easy to get wrong later:
 *
 *   - Public queries must read `published_snapshot`, never the live columns. There is
 *     one reader for this (`publishedRows` below) so a new screen cannot quietly take
 *     the shortcut.
 *   - Unpublishing clears the snapshot. A record that is not published has no public
 *     representation at all, so its media stops being publicly fetchable in the same
 *     instant (see the `published_media` view).
 *   - `updated_at > published_at` means "this draft has changes the public has not
 *     seen". The admin shows that state rather than guessing from a flag.
 */

export type PublishStatus = 'draft' | 'published' | 'archived';

/** Every table that follows the snapshot lifecycle. The list is the allow-list: no
 *  caller can reach a table that is not named here, so a table name never has to be
 *  trusted from a URL or a form. */
export const PUBLISHABLE_TABLES = [
  'products',
  'projects',
  'case_studies',
  'industries',
  'technology_groups',
  'why_us_points',
  'process_steps',
  'team_members',
  'capabilities',
  'announcements',
  'final_cta',
] as const;

export type PublishableTable = (typeof PUBLISHABLE_TABLES)[number];

export function isPublishableTable(value: string): value is PublishableTable {
  return (PUBLISHABLE_TABLES as readonly string[]).includes(value);
}

/** Singletons are pinned to id 1 and have no `sort_order` or `is_featured`. */
const SINGLETONS = new Set<string>(['final_cta', 'hero_content', 'footer_config']);

export type LifecycleRow = {
  id: number;
  status: PublishStatus;
  published_at: Date | null;
  updated_at: Date;
};

/** What the admin shows next to a record. Derived, never stored, so it cannot drift. */
export type PublicationState = 'draft' | 'published' | 'published-with-changes' | 'archived';

/**
 * SQL that answers "does the draft differ from what was published?" for one row.
 *
 * `alias` must be the table alias the surrounding query uses, because `to_jsonb(t)`
 * needs the whole row. Both sides are built by the same function from the same column
 * types, so the comparison is exact — unlike comparing the two timestamps, which
 * reported no change for an edit made within a second of publishing, and reported a
 * change for a save that altered nothing.
 *
 * The excluded keys are the lifecycle's own bookkeeping: they differ by definition
 * after a publish and are not part of what a visitor sees.
 */
export function unpublishedChangesSql(alias: string): string {
  const drop = `- 'published_snapshot' - 'updated_at' - 'published_at' - 'status'`;
  return `(${alias}.published_snapshot IS NOT NULL
      AND (to_jsonb(${alias}) ${drop}) <> (${alias}.published_snapshot ${drop}))`;
}

/**
 * What the admin shows next to a record. Derived, never stored, so it cannot drift.
 *
 * `has_unpublished_changes` comes from `unpublishedChangesSql`. Without it a published
 * record is reported as simply published: claiming unpublished edits on the strength of
 * a timestamp alone was wrong often enough to be worse than saying nothing.
 */
export function publicationState(
  row: Pick<LifecycleRow, 'status' | 'published_at'> & { has_unpublished_changes?: boolean | null },
): PublicationState {
  if (row.status === 'archived') return 'archived';
  if (row.status !== 'published' || !row.published_at) return 'draft';
  return row.has_unpublished_changes ? 'published-with-changes' : 'published';
}

/**
 * Publish: copy the row as it stands into its own snapshot, atomically.
 *
 * `to_jsonb(t) - 'published_snapshot'` is deliberate — the snapshot must not contain a
 * previous snapshot, or each publish would nest the last one and the column would grow
 * without bound.
 */
export async function publishRecord(table: PublishableTable, id: number): Promise<void> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to publish unknown table ${table}`);
  await query(
    `UPDATE ${table} AS t
        SET status = 'published',
            published_at = now(),
            published_snapshot = to_jsonb(t) - 'published_snapshot'
      WHERE t.id = $1`,
    [id],
  );
}

/**
 * Unpublish: the record keeps its draft content and loses its public representation
 * entirely. Clearing the snapshot rather than flipping a flag is what guarantees no
 * cached reader, no sitemap entry and no media URL can still resolve to it.
 */
export async function unpublishRecord(table: PublishableTable, id: number): Promise<void> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to unpublish unknown table ${table}`);
  await query(
    `UPDATE ${table} SET status = 'draft', published_at = NULL, published_snapshot = NULL WHERE id = $1`,
    [id],
  );
}

/**
 * Archive: out of the admin's default view and off the public site, but not deleted.
 * Used instead of deletion wherever a record may be referenced by something else.
 */
export async function archiveRecord(table: PublishableTable, id: number): Promise<void> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to archive unknown table ${table}`);
  await query(
    `UPDATE ${table} SET status = 'archived', published_at = NULL, published_snapshot = NULL WHERE id = $1`,
    [id],
  );
}

/**
 * The one public reader. Returns the published snapshots of a table, ordered by the
 * snapshot's own sort order so the public ordering is the ordering that was published
 * rather than whatever the draft now says.
 *
 * Every public page goes through this. There is no second path that reads live columns,
 * which is the only way "drafts never reach the public" stays true as pages are added.
 */
export async function publishedRows<T>(table: PublishableTable, limit?: number): Promise<T[]> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to read unknown table ${table}`);
  const order = SINGLETONS.has(table)
    ? 'ORDER BY id'
    : `ORDER BY COALESCE((published_snapshot ->> 'sort_order')::int, 0), id`;
  const rows = await query<{ snapshot: T }>(
    `SELECT published_snapshot AS snapshot
       FROM ${table}
      WHERE status = 'published' AND published_snapshot IS NOT NULL
      ${order}
      ${limit ? `LIMIT ${Number(limit) || 0}` : ''}`,
  );
  return rows.map((r) => r.snapshot);
}

/**
 * The draft reader, for the authenticated preview only.
 *
 * It returns live columns in the same snapshot shape, so one resolver can render either
 * a draft or the published site without a second set of field mappings. It is called
 * from exactly one place — the admin-only preview route — and never from a public page;
 * `publishedRows` above is the only reader a visitor can reach.
 */
export async function draftRows<T>(table: PublishableTable): Promise<T[]> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to read unknown table ${table}`);
  const order = SINGLETONS.has(table) ? 'ORDER BY t.id' : 'ORDER BY t.sort_order, t.id';
  const rows = await query<{ snapshot: T }>(
    `SELECT to_jsonb(t) - 'published_snapshot' AS snapshot
       FROM ${table} AS t
      WHERE t.status <> 'archived'
      ${order}`,
  );
  return rows.map((r) => r.snapshot);
}

/** One published record by slug, for a public detail route. */
export async function publishedBySlug<T>(table: PublishableTable, slug: string): Promise<T | null> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to read unknown table ${table}`);
  const row = await queryOne<{ snapshot: T }>(
    `SELECT published_snapshot AS snapshot
       FROM ${table}
      WHERE status = 'published'
        AND published_snapshot IS NOT NULL
        AND published_snapshot ->> 'slug' = $1
      LIMIT 1`,
    [slug],
  );
  return row?.snapshot ?? null;
}

/** One published record by id, for resolving a relation. */
export async function publishedById<T>(table: PublishableTable, id: number): Promise<T | null> {
  if (!isPublishableTable(table)) throw new Error(`Refusing to read unknown table ${table}`);
  const row = await queryOne<{ snapshot: T }>(
    `SELECT published_snapshot AS snapshot
       FROM ${table}
      WHERE status = 'published' AND published_snapshot IS NOT NULL AND id = $1`,
    [id],
  );
  return row?.snapshot ?? null;
}
