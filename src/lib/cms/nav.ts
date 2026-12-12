import { query, queryOne } from '../db';
import { decodeDestination, destinationHref, type Destination } from '../content/destinations';
import type { Lang } from '../i18n';

/**
 * GP-04 — the navigation manager.
 *
 * Header, footer and legal links are rows in one table, separated by `location`, with
 * one optional level of nesting in the header. Every link's target is a validated
 * `Destination`, the same structure a call to action uses, so a navigation link cannot
 * point somewhere a CTA is not allowed to point.
 *
 * A link whose destination does not resolve to a real href is dropped from the public
 * menu rather than rendered dead. That is the same rule the CTA resolver follows.
 */

export const NAV_LOCATIONS = [
  { value: 'header', label: 'Header menu' },
  { value: 'footer', label: 'Footer links' },
  { value: 'legal', label: 'Legal links' },
] as const;

export type NavLocation = (typeof NAV_LOCATIONS)[number]['value'];

export function isNavLocation(value: string): value is NavLocation {
  return NAV_LOCATIONS.some((l) => l.value === value);
}

export type NavRow = {
  id: number;
  location: NavLocation;
  parent_id: number | null;
  label_bn: string;
  label_en: string;
  destination: unknown;
  sort_order: number;
  is_visible: boolean;
  status: 'draft' | 'published' | 'archived';
  updated_at: Date;
};

export async function listNav(location?: NavLocation): Promise<NavRow[]> {
  const where = location ? 'WHERE location = $1' : '';
  return query<NavRow>(
    `SELECT * FROM nav_items ${where} ORDER BY location, parent_id NULLS FIRST, sort_order, id`,
    location ? [location] : [],
  );
}

export async function getNavItem(id: number): Promise<NavRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryOne<NavRow>('SELECT * FROM nav_items WHERE id = $1', [id]);
}

export type SaveNavResult = { ok: true; id: number } | { ok: false; errors: Record<string, string> };

export async function saveNavItem(id: number | null, fd: FormData): Promise<SaveNavResult> {
  const errors: Record<string, string> = {};
  const labelBn = String(fd.get('label_bn') ?? '').trim().slice(0, 60);
  const labelEn = String(fd.get('label_en') ?? '').trim().slice(0, 60);
  if (!labelBn && !labelEn) errors.label_en = 'Enter the link text in at least one language.';

  const location = String(fd.get('location') ?? 'header');
  if (!isNavLocation(location)) errors.location = 'Choose where this link belongs.';

  const destination = decodeDestination(String(fd.get('destination') ?? ''));
  if (destination.kind === 'none') errors.destination = 'Choose where this link goes.';

  // Only the header nests, and only one level deep: a third level has no rendering.
  let parentId: number | null = Number(fd.get('parent_id')) || null;
  if (parentId) {
    const parent = await getNavItem(parentId);
    if (!parent || parent.location !== location || parent.parent_id !== null || parent.id === id) {
      parentId = null;
    }
  }
  if (parentId && location !== 'header') parentId = null;

  if (Object.keys(errors).length) return { ok: false, errors };

  const values = [
    location,
    parentId,
    labelBn,
    labelEn,
    JSON.stringify(destination),
    Number(fd.get('sort_order')) || 0,
    fd.get('is_visible') === 'on',
    fd.get('publish') === 'on' ? 'published' : 'draft',
  ];

  if (id) {
    await query(
      `UPDATE nav_items
          SET location=$1, parent_id=$2, label_bn=$3, label_en=$4, destination=$5::jsonb,
              sort_order=$6, is_visible=$7, status=$8, updated_at=now()
        WHERE id=$9`,
      [...values, id],
    );
    return { ok: true, id };
  }

  const row = await queryOne<{ id: number }>(
    `INSERT INTO nav_items (location, parent_id, label_bn, label_en, destination, sort_order, is_visible, status)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8) RETURNING id`,
    values,
  );
  if (!row) return { ok: false, errors: { _form: 'The link could not be saved.' } };
  return { ok: true, id: row.id };
}

export async function deleteNavItem(id: number): Promise<void> {
  // Children cascade in the schema, so removing a parent removes its submenu with it.
  await query('DELETE FROM nav_items WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// Public shape
// ---------------------------------------------------------------------------

export type PublicNavLink = { label: string; href: string; children: PublicNavLink[] };

const pick = (lang: Lang, bn: string, en: string) => (lang === 'bn' ? bn || en : en || bn);

/**
 * The menu a visitor sees: published, visible, with a destination that resolves. When
 * nothing is published this returns an empty array, and the header keeps its built-in
 * menu — a site with no navigation at all would be worse than the default.
 */
export async function publicNav(location: NavLocation, lang: Lang): Promise<PublicNavLink[]> {
  const rows = await query<NavRow>(
    `SELECT * FROM nav_items
      WHERE location = $1 AND status = 'published' AND is_visible = TRUE
      ORDER BY parent_id NULLS FIRST, sort_order, id`,
    [location],
  );

  const build = (row: NavRow): PublicNavLink | null => {
    const destination = row.destination as Destination | null;
    const parsed = destination ? decodeDestination(JSON.stringify(destination)) : { kind: 'none' as const };
    const href = destinationHref(parsed, lang);
    if (!href) return null;
    return { label: pick(lang, row.label_bn, row.label_en), href, children: [] };
  };

  const tops = rows.filter((r) => r.parent_id === null);
  const out: PublicNavLink[] = [];
  for (const top of tops) {
    const link = build(top);
    if (!link) continue;
    for (const child of rows.filter((r) => r.parent_id === top.id)) {
      const childLink = build(child);
      if (childLink) link.children.push(childLink);
    }
    out.push(link);
  }
  return out;
}
