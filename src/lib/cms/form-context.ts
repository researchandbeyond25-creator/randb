import type { MediaSummary } from '@/components/admin/kit/MediaField';
import { getMediaMany, mediaUrl, type MediaRow } from './media';
import { listCtas } from './cta';
import { relationChoices } from './records';
import type { Field } from './schema';
import type { FieldContext } from '@/components/admin/cms/Fields';

/**
 * GP-04 — everything a CMS form needs besides the record itself.
 *
 * A form shows media thumbnails, a button list and the records it can link to. Loading
 * those per field would be a query per control; this gathers exactly the ids the form
 * actually references and fetches each kind once.
 */

export function toMediaSummary(row: MediaRow): MediaSummary {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    originalName: row.original_name,
    folder: row.folder,
    altBn: row.alt_bn,
    altEn: row.alt_en,
    width: row.width,
    height: row.height,
    usageCount: 0,
    url: row.external_url ?? mediaUrl(row.id),
    thumb: row.kind === 'image' ? mediaUrl(row.id) : null,
  };
}

function referencedMediaIds(fields: readonly Field[], row: Record<string, unknown>): number[] {
  const ids: number[] = [];
  for (const field of fields) {
    if (field.type === 'media') {
      const id = Number(row[field.name]);
      if (Number.isInteger(id) && id > 0) ids.push(id);
    }
    if (field.type === 'media-list' && Array.isArray(row[field.name])) {
      for (const raw of row[field.name] as unknown[]) {
        const id = Number(raw);
        if (Number.isInteger(id) && id > 0) ids.push(id);
      }
    }
  }
  return ids;
}

export async function buildFieldContext(
  fields: readonly Field[],
  row: Record<string, unknown>,
  errors?: Record<string, string>,
): Promise<FieldContext> {
  const needsCta = fields.some((f) => f.type === 'cta');
  const targets = new Set(
    fields
      .filter((f) => f.type === 'relation' || f.type === 'relation-one')
      .map((f) => f.target ?? 'services'),
  );

  const [mediaRows, ctas, choiceEntries] = await Promise.all([
    getMediaMany(referencedMediaIds(fields, row)),
    needsCta ? listCtas() : Promise.resolve([]),
    Promise.all([...targets].map(async (t) => [t, await relationChoices(t)] as const)),
  ]);

  const media = new Map<number, MediaSummary>();
  for (const [id, mediaRow] of mediaRows) media.set(id, toMediaSummary(mediaRow));

  return {
    media,
    ctas,
    choices: Object.fromEntries(choiceEntries) as FieldContext['choices'],
    errors,
  };
}
