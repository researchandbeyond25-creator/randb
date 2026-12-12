import { query, queryOne } from '../db';
import { DEFAULT_SECTIONS, SECTION_ORDER, STRUCTURAL_SECTIONS } from '../content/sections';
import type { SectionKey } from '../content/types';

/**
 * GP-04 — the homepage Page Builder's persistence.
 *
 * The section *types* are not defined here. `src/lib/content/sections.ts` remains the
 * only registry; this module stores configuration for keys that registry already
 * knows, and ignores a stored key the registry has dropped. That is what keeps there
 * from being a second, drifting list of what a homepage can contain.
 *
 * Draft and published are different data, as everywhere else in GP-04:
 *
 *   `homepage_sections` rows   the draft the owner is editing
 *   `page_publications`        one JSON snapshot per page — what visitors get
 *
 * Publishing serialises the rows into the snapshot in a single statement, so a visitor
 * never sees a half-applied reorder. Unpublishing removes the snapshot, and the public
 * page falls back to the registry defaults rather than to the draft.
 */

/** Which properties each section genuinely supports.
 *
 *  This is the honesty gate for the whole Page Builder: the editor renders a control
 *  only when the section's capabilities name it, and a capability is listed only where
 *  the rendering path actually reads it. A control that did nothing would be worse
 *  than no control, so the two are kept in step by this one table. */
export type SectionCapability =
  | 'heading'
  | 'align'
  | 'width'
  | 'columns'
  | 'background'
  | 'padding'
  | 'responsive'
  | 'source'
  | 'category'
  | 'limit'
  | 'sort';

/**
 * Which section supports which property, matched one-for-one against what the
 * component actually reads from `src/components/site/presentation.ts`.
 *
 * Notable absences, all for the same reason — the renderer does not implement them:
 *
 *  - The hero, the announcement bar, the consultation form, the header and the footer
 *    take no presentation properties. They are edited through their own screens.
 *  - `background` is absent on the three dark bands (why us, process, closing call to
 *    action). Their headings are rendered for a dark plane, so a light background would
 *    produce unreadable text.
 *  - `columns` is absent where the grid is the section's composition rather than a card
 *    collection: the three-up capability strip, the two-column FAQ, the case-study
 *    stack, the technology matrix.
 *  - `align` is absent on the closing call to action, which has no SectionHeading.
 */
const PRESENTATION: SectionCapability[] = ['heading', 'align', 'width', 'background', 'padding', 'responsive'];
const DARK_PRESENTATION: SectionCapability[] = ['heading', 'align', 'width', 'padding', 'responsive'];

export const SECTION_CAPABILITIES: Partial<Record<SectionKey, SectionCapability[]>> = {
  announcement: [],
  header: [],
  hero: [],
  capabilities: PRESENTATION,
  services: [...PRESENTATION, 'columns', 'limit'],
  products: [...PRESENTATION, 'columns', 'source', 'category', 'limit', 'sort'],
  projects: [...PRESENTATION, 'columns', 'source', 'category', 'limit', 'sort'],
  'case-studies': [...PRESENTATION, 'source', 'limit', 'sort'],
  industries: [...PRESENTATION, 'columns', 'limit'],
  technology: [...PRESENTATION, 'limit'],
  'why-us': [...DARK_PRESENTATION, 'columns'],
  process: DARK_PRESENTATION,
  about: PRESENTATION,
  testimonials: [...PRESENTATION, 'limit'],
  insights: [...PRESENTATION, 'limit'],
  faq: [...PRESENTATION, 'limit'],
  consultation: [],
  'final-cta': ['width', 'padding', 'responsive'],
  footer: [],
};

export function capabilitiesOf(key: SectionKey): SectionCapability[] {
  return SECTION_CAPABILITIES[key] ?? [];
}

export function supports(key: SectionKey, capability: SectionCapability): boolean {
  return capabilitiesOf(key).includes(capability);
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

export type SectionProps = {
  align: 'start' | 'center';
  width: 'narrow' | 'default' | 'wide';
  columns: 2 | 3 | 4;
  background: 'default' | 'canvas' | 'paper';
  padding: 'compact' | 'default' | 'spacious';
  hide_on_mobile: boolean;
  hide_on_desktop: boolean;
  source: 'all' | 'featured' | 'manual' | 'category';
  manual_ids: number[];
  /** The category a `category` source matches, exactly. Empty selects nothing. */
  category: string;
  /**
   * Opt-in widening: when the chosen source matches nothing, show every eligible
   * record instead of hiding the section. Off by default, because broadening an
   * owner's selection without being asked publishes records they did not choose.
   */
  empty_fallback: boolean;
  limit: number;
  sort: 'order' | 'newest';
};

export const DEFAULT_PROPS: SectionProps = {
  align: 'start',
  width: 'default',
  columns: 3,
  background: 'default',
  padding: 'default',
  hide_on_mobile: false,
  hide_on_desktop: false,
  source: 'all',
  manual_ids: [],
  category: '',
  empty_fallback: false,
  limit: 0,
  sort: 'order',
};

const ONE_OF = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

/** Reads a stored props object, discarding anything unrecognised. */
export function readProps(raw: unknown): SectionProps {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const limit = Number(o.limit);
  return {
    align: ONE_OF(o.align, ['start', 'center'] as const, 'start'),
    width: ONE_OF(o.width, ['narrow', 'default', 'wide'] as const, 'default'),
    columns: ([2, 3, 4] as const).includes(Number(o.columns) as 2 | 3 | 4) ? (Number(o.columns) as 2 | 3 | 4) : 3,
    background: ONE_OF(o.background, ['default', 'canvas', 'paper'] as const, 'default'),
    padding: ONE_OF(o.padding, ['compact', 'default', 'spacious'] as const, 'default'),
    hide_on_mobile: o.hide_on_mobile === true,
    hide_on_desktop: o.hide_on_desktop === true,
    source: ONE_OF(o.source, ['all', 'featured', 'manual', 'category'] as const, 'all'),
    manual_ids: Array.isArray(o.manual_ids)
      ? (o.manual_ids as unknown[]).map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 40)
      : [],
    category: typeof o.category === 'string' ? o.category.trim().slice(0, 80) : '',
    empty_fallback: o.empty_fallback === true,
    limit: Number.isFinite(limit) && limit > 0 ? Math.min(Math.trunc(limit), 48) : 0,
    sort: ONE_OF(o.sort, ['order', 'newest'] as const, 'order'),
  };
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export type SectionRow = {
  key: SectionKey;
  enabled: boolean;
  sort_order: number;
  variant: string;
  heading_kicker_bn: string;
  heading_kicker_en: string;
  heading_title_bn: string;
  heading_title_en: string;
  heading_lead_bn: string;
  heading_lead_en: string;
  props: SectionProps;
  structural: boolean;
};

type RawRow = Omit<SectionRow, 'props' | 'structural'> & { props: unknown };

const DEFAULT_ORDER = new Map(SECTION_ORDER.map((key, i) => [key, (i + 1) * 10]));

function blankRow(key: SectionKey): SectionRow {
  const fallback = DEFAULT_SECTIONS.find((s) => s.key === key);
  return {
    key,
    enabled: fallback?.enabled ?? true,
    sort_order: fallback?.sort_order ?? DEFAULT_ORDER.get(key) ?? 999,
    variant: '',
    heading_kicker_bn: '',
    heading_kicker_en: '',
    heading_title_bn: '',
    heading_title_en: '',
    heading_lead_bn: '',
    heading_lead_en: '',
    props: DEFAULT_PROPS,
    structural: STRUCTURAL_SECTIONS.has(key),
  };
}

/**
 * The draft, as the builder shows it: one entry per section the registry knows, with
 * the owner's stored configuration where there is one. A stored key the registry no
 * longer has is skipped — it cannot be rendered, so offering it would be a lie.
 */
export async function getDraftSections(): Promise<SectionRow[]> {
  const stored = await query<RawRow>('SELECT * FROM homepage_sections');
  const byKey = new Map(stored.map((r) => [r.key, r]));

  return SECTION_ORDER.map((key) => {
    const row = byKey.get(key);
    if (!row) return blankRow(key);
    return {
      ...blankRow(key),
      enabled: row.enabled,
      sort_order: row.sort_order,
      variant: row.variant ?? '',
      heading_kicker_bn: row.heading_kicker_bn ?? '',
      heading_kicker_en: row.heading_kicker_en ?? '',
      heading_title_bn: row.heading_title_bn ?? '',
      heading_title_en: row.heading_title_en ?? '',
      heading_lead_bn: row.heading_lead_bn ?? '',
      heading_lead_en: row.heading_lead_en ?? '',
      props: readProps(row.props),
    };
  }).sort((a, b) => a.sort_order - b.sort_order || SECTION_ORDER.indexOf(a.key) - SECTION_ORDER.indexOf(b.key));
}

/**
 * What the public homepage renders. Falls back to the registry defaults when the page
 * has never been published, so a fresh install looks exactly as it did before GP-04.
 */
export async function getPublishedSections(): Promise<SectionRow[]> {
  const row = await queryOne<{ snapshot: unknown }>(`SELECT snapshot FROM page_publications WHERE page = 'home'`);
  if (!row?.snapshot || !Array.isArray(row.snapshot)) return SECTION_ORDER.map(blankRow);

  const stored = row.snapshot as RawRow[];
  const byKey = new Map(stored.filter((r) => SECTION_ORDER.includes(r.key)).map((r) => [r.key, r]));
  return SECTION_ORDER.map((key) => {
    const s = byKey.get(key);
    if (!s) return blankRow(key);
    return { ...blankRow(key), ...s, props: readProps(s.props), structural: STRUCTURAL_SECTIONS.has(key) };
  }).sort((a, b) => a.sort_order - b.sort_order || SECTION_ORDER.indexOf(a.key) - SECTION_ORDER.indexOf(b.key));
}

export async function pageState(): Promise<{ publishedAt: Date | null; draftChangedAt: Date | null; dirty: boolean }> {
  const [pub, draft] = await Promise.all([
    queryOne<{ published_at: Date }>(`SELECT published_at FROM page_publications WHERE page = 'home'`),
    queryOne<{ changed: Date | null }>(`SELECT max(updated_at) AS changed FROM homepage_sections`),
  ]);
  const publishedAt = pub?.published_at ?? null;
  const draftChangedAt = draft?.changed ?? null;
  return {
    publishedAt,
    draftChangedAt,
    dirty: !publishedAt || (draftChangedAt !== null && draftChangedAt.getTime() > publishedAt.getTime()),
  };
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

function isSectionKey(value: string): value is SectionKey {
  return (SECTION_ORDER as string[]).includes(value);
}

export async function saveSection(
  key: string,
  patch: {
    enabled: boolean;
    variant: string;
    heading: Record<string, string>;
    props: Partial<SectionProps>;
  },
): Promise<void> {
  if (!isSectionKey(key)) throw new Error('Unknown section');

  // Structural sections carry the site's navigation and its conversion form. They can
  // be restyled but not switched off, so an invalid page configuration is not
  // reachable from this screen.
  const enabled = STRUCTURAL_SECTIONS.has(key) ? true : patch.enabled;
  const props = readProps({ ...DEFAULT_PROPS, ...patch.props });

  await query(
    `INSERT INTO homepage_sections
       (key, enabled, sort_order, variant,
        heading_kicker_bn, heading_kicker_en, heading_title_bn, heading_title_en,
        heading_lead_bn, heading_lead_en, props, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
     ON CONFLICT (key) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       variant = EXCLUDED.variant,
       heading_kicker_bn = EXCLUDED.heading_kicker_bn,
       heading_kicker_en = EXCLUDED.heading_kicker_en,
       heading_title_bn = EXCLUDED.heading_title_bn,
       heading_title_en = EXCLUDED.heading_title_en,
       heading_lead_bn = EXCLUDED.heading_lead_bn,
       heading_lead_en = EXCLUDED.heading_lead_en,
       props = EXCLUDED.props,
       updated_at = now()`,
    [
      key,
      enabled,
      DEFAULT_ORDER.get(key) ?? 999,
      patch.variant.slice(0, 40),
      (patch.heading.kicker_bn ?? '').slice(0, 80),
      (patch.heading.kicker_en ?? '').slice(0, 80),
      (patch.heading.title_bn ?? '').slice(0, 160),
      (patch.heading.title_en ?? '').slice(0, 160),
      (patch.heading.lead_bn ?? '').slice(0, 400),
      (patch.heading.lead_en ?? '').slice(0, 400),
      JSON.stringify(props),
    ],
  );
}

/** Applies a new order in one statement, so no intermediate state is ever readable. */
export async function reorderSections(keys: string[]): Promise<void> {
  const clean = keys.filter(isSectionKey);
  if (!clean.length) return;
  const values = clean.map((key, i) => ({ key, order: (i + 1) * 10 }));
  await query(
    `INSERT INTO homepage_sections (key, sort_order, updated_at)
     SELECT (v ->> 'key'), (v ->> 'order')::int, now()
       FROM jsonb_array_elements($1::jsonb) AS v
     ON CONFLICT (key) DO UPDATE SET sort_order = EXCLUDED.sort_order, updated_at = now()`,
    [JSON.stringify(values)],
  );
}

export async function setSectionEnabled(key: string, enabled: boolean): Promise<void> {
  if (!isSectionKey(key)) throw new Error('Unknown section');
  if (STRUCTURAL_SECTIONS.has(key) && !enabled) return;
  await query(
    `INSERT INTO homepage_sections (key, enabled, sort_order, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (key) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now()`,
    [key, enabled, DEFAULT_ORDER.get(key as SectionKey) ?? 999],
  );
}

/** Back to the registry defaults. The draft is cleared; the published page is not. */
export async function restoreDefaultSections(): Promise<void> {
  await query('DELETE FROM homepage_sections');
}

export async function publishPage(adminId: number | null): Promise<void> {
  const rows = await getDraftSections();
  await query(
    `INSERT INTO page_publications (page, snapshot, published_at, published_by)
     VALUES ('home', $1::jsonb, now(), $2)
     ON CONFLICT (page) DO UPDATE SET snapshot = EXCLUDED.snapshot,
                                      published_at = EXCLUDED.published_at,
                                      published_by = EXCLUDED.published_by`,
    [JSON.stringify(rows), adminId],
  );
}

/** The homepage returns to the registry defaults. Content records are untouched. */
export async function unpublishPage(): Promise<void> {
  await query(`DELETE FROM page_publications WHERE page = 'home'`);
}
