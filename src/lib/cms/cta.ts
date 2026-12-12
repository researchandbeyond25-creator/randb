import { query, queryOne } from '../db';
import { pick, type Lang } from '../i18n';
import {
  describeDestination as describeResolved,
  destinationHref,
  parseDestination,
} from '../content/destinations';
import type { Cta, CtaIntent } from '../content/types';

/**
 * GP-04 — the reusable call-to-action library.
 *
 * Every button on the business website comes from a row here. Two consequences, both
 * deliberate:
 *
 *  - **A destination is a `Destination` value, not a URL string.** It is produced by
 *    the DestinationPicker and resolved by `destinationHref`, so the rules GP-03 put
 *    in code — no `javascript:`, no unbuilt detail route, no protocol-relative host —
 *    apply to every CTA in the system without each editor re-checking them.
 *
 *  - **A CTA that cannot resolve is dropped, never rendered dead.** `toCta` returns
 *    null when the destination resolves to nothing, and the callers filter nulls out.
 *    A misconfigured button disappears; it never becomes a link that goes nowhere.
 *
 * This creates no second lead path. A consultation CTA points at the existing inquiry
 * form, which keeps its endpoint, its validation and its UTM handling untouched.
 */

export type CtaRow = {
  id: number;
  key: string;
  intent: CtaIntent;
  label_bn: string;
  label_en: string;
  destination: unknown;
  variant: 'primary' | 'secondary' | 'ghost' | 'link';
  is_active: boolean;
  sort_order: number;
};

export const CTA_INTENTS: { value: CtaIntent; label: string; hint: string }[] = [
  { value: 'consultation', label: 'Book a consultation', hint: 'Opens the consultation form.' },
  { value: 'discuss-project', label: 'Discuss a project', hint: 'Opens the form with the project in mind.' },
  { value: 'quotation', label: 'Request a quotation', hint: 'For a product with a hidden price.' },
  { value: 'product-demo', label: 'See a demonstration', hint: 'Points at a demo address or video.' },
  { value: 'similar-project', label: 'Ask about similar work', hint: 'Shown on a project page.' },
  { value: 'whatsapp', label: 'Message on WhatsApp', hint: 'Opens WhatsApp with a prefilled message.' },
  { value: 'explore-service', label: 'Explore a service', hint: 'Links to a service.' },
  { value: 'explore-product', label: 'Explore a product', hint: 'Links to a product.' },
];

export async function listCtas(includeInactive = true): Promise<CtaRow[]> {
  return query<CtaRow>(
    `SELECT * FROM cta_definitions ${includeInactive ? '' : 'WHERE is_active'} ORDER BY sort_order, id`,
  );
}

export async function getCta(id: number): Promise<CtaRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryOne<CtaRow>('SELECT * FROM cta_definitions WHERE id = $1', [id]);
}

export async function ctaMap(): Promise<Map<number, CtaRow>> {
  const rows = await listCtas(false);
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * Resolves a stored CTA for one language. Returns null — rather than a dead button —
 * when the row is missing, inactive, unlabelled, or its destination does not resolve.
 */
export function toCta(row: CtaRow | undefined | null, lang: Lang): Cta | null {
  if (!row || !row.is_active) return null;
  const label = pick(lang, row.label_bn, row.label_en).trim();
  if (!label) return null;

  const destination = parseDestination(row.destination);
  if (!destination) return null;
  const href = destinationHref(destination, lang);
  if (!href) return null;

  return {
    intent: row.intent,
    label,
    href,
    external: destination.kind === 'external' || destination.kind === 'whatsapp',
    variant: row.variant,
  };
}

/** Several CTAs in order, with the ones that do not resolve removed. */
export function toCtas(ids: readonly (number | null | undefined)[], map: Map<number, CtaRow>, lang: Lang): Cta[] {
  return ids
    .map((id) => (id ? toCta(map.get(id), lang) : null))
    .filter((c): c is Cta => c !== null);
}

export type SaveCtaResult = { ok: true; id: number } | { ok: false; errors: Record<string, string> };

export async function saveCta(id: number | null, fd: FormData): Promise<SaveCtaResult> {
  const errors: Record<string, string> = {};
  const key = String(fd.get('key') ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  const intent = String(fd.get('intent') ?? '') as CtaIntent;
  const label_bn = String(fd.get('label_bn') ?? '').trim().slice(0, 80);
  const label_en = String(fd.get('label_en') ?? '').trim().slice(0, 80);
  const variant = String(fd.get('variant') ?? 'primary');

  if (!key) errors.key = 'A key is required.';
  if (!CTA_INTENTS.some((i) => i.value === intent)) errors.intent = 'Choose what this button is for.';
  if (!label_bn && !label_en) errors.label_bn = 'Give the button a label in at least one language.';

  const destination = parseDestination(safeJson(String(fd.get('destination') ?? '')));
  if (!destination) errors.destination = 'Choose a destination this button can actually reach.';

  if (!errors.key) {
    const clash = await queryOne<{ id: number }>('SELECT id FROM cta_definitions WHERE key = $1 AND id <> $2', [
      key,
      id ?? 0,
    ]);
    if (clash) errors.key = 'Another button already uses that key.';
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const values = [
    key,
    intent,
    label_bn,
    label_en,
    JSON.stringify(destination),
    ['primary', 'secondary', 'ghost', 'link'].includes(variant) ? variant : 'primary',
    fd.get('is_active') === 'on',
    Number(fd.get('sort_order') ?? 0) || 0,
  ];

  if (id) {
    await query(
      `UPDATE cta_definitions
          SET key=$2, intent=$3, label_bn=$4, label_en=$5, destination=$6, variant=$7,
              is_active=$8, sort_order=$9, updated_at = now()
        WHERE id=$1`,
      [id, ...values],
    );
    return { ok: true, id };
  }
  const row = await queryOne<{ id: number }>(
    `INSERT INTO cta_definitions (key, intent, label_bn, label_en, destination, variant, is_active, sort_order)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    values,
  );
  if (!row) return { ok: false, errors: { _form: 'The button could not be saved.' } };
  return { ok: true, id: row.id };
}

export async function deleteCta(id: number): Promise<void> {
  // Every reference is ON DELETE SET NULL, so a record that used this button simply
  // loses its button rather than breaking.
  await query('DELETE FROM cta_definitions WHERE id = $1', [id]);
}

function safeJson(raw: string): unknown {
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Describes a stored destination for an admin list, without resolving it to a URL. */
export function describeStoredDestination(value: unknown): string {
  const destination = parseDestination(value);
  return destination ? describeResolved(destination) : 'Not set';
}
