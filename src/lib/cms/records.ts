import { query, queryOne } from '../db';
import { publicationState, unpublishedChangesSql, type PublicationState, type PublishStatus } from './publish';
import { allFields, fieldColumns, type EntityDef, type Field } from './schema';

/**
 * GP-04 — reading and writing any described entity.
 *
 * Everything here is driven by the entity descriptions in `./schema`, which is what
 * keeps ten admin modules behaving identically. Two things are worth knowing:
 *
 *  - **Column names never come from the request.** A form value is only used when the
 *    description says a field of that name exists, and the SQL is built from the
 *    description. A posted field the entity does not define is ignored outright, so
 *    the form is not an open door onto the table.
 *
 *  - **Saving never publishes.** `saveRecord` writes the live columns and leaves
 *    `published_snapshot` alone. Publishing is a separate, deliberate action; see
 *    `./publish`.
 */

export type RecordRow = Record<string, unknown> & {
  id: number;
  status: PublishStatus;
  published_at: Date | null;
  updated_at: Date;
  /** Computed by the query, not stored: see `unpublishedChangesSql`. */
  has_unpublished_changes?: boolean;
};

export type ListQuery = {
  search?: string;
  status?: string;
  page?: number;
  perPage?: number;
  sort?: string;
};

export type ListResult = {
  rows: (RecordRow & { state: PublicationState })[];
  total: number;
  page: number;
  perPage: number;
  pages: number;
  counts: Record<string, number>;
};

const STATUSES: PublishStatus[] = ['draft', 'published', 'archived'];

/** The text columns a search should look in: every non-bilingual and bilingual text field. */
function searchableColumns(def: EntityDef): string[] {
  const out: string[] = [];
  for (const field of allFields(def)) {
    if (field.type === 'text' || field.type === 'textarea' || field.type === 'slug') {
      out.push(...fieldColumns(field));
    }
  }
  return out;
}

export async function listRecords(def: EntityDef, q: ListQuery = {}): Promise<ListResult> {
  const perPage = Math.min(Math.max(q.perPage ?? 20, 5), 100);
  const page = Math.max(q.page ?? 1, 1);

  const where: string[] = [];
  const params: unknown[] = [];

  if (q.search?.trim()) {
    const cols = searchableColumns(def);
    if (cols.length) {
      params.push(`%${q.search.trim()}%`);
      const i = params.length;
      where.push(`(${cols.map((c) => `${c} ILIKE $${i}`).join(' OR ')})`);
    }
  }
  if (q.status && STATUSES.includes(q.status as PublishStatus)) {
    params.push(q.status);
    where.push(`status = $${params.length}`);
  } else {
    // Archived records are out of the way by default but never deleted.
    where.push(`status <> 'archived'`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM ${def.table} ${clause}`, params);
  const total = totalRow?.n ?? 0;

  const order = def.hasFeatured ? 'is_featured DESC, sort_order, id' : 'sort_order, id';
  const rows = await query<RecordRow>(
    `SELECT t.*, ${unpublishedChangesSql('t')} AS has_unpublished_changes
       FROM ${def.table} AS t ${clause} ORDER BY ${order} LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`,
    params,
  );

  const countRows = await query<{ status: string; n: number }>(
    `SELECT status, count(*)::int AS n FROM ${def.table} GROUP BY status`,
  );
  const counts: Record<string, number> = { all: 0 };
  for (const r of countRows) {
    counts[r.status] = r.n;
    if (r.status !== 'archived') counts.all += r.n;
  }

  return {
    rows: rows.map((r) => ({ ...r, state: publicationState(r) })),
    total,
    page,
    perPage,
    pages: Math.max(Math.ceil(total / perPage), 1),
    counts,
  };
}

export async function getRecord(def: EntityDef, id: number): Promise<RecordRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryOne<RecordRow>(
    `SELECT t.*, ${unpublishedChangesSql('t')} AS has_unpublished_changes
       FROM ${def.table} AS t WHERE t.id = $1`,
    [id],
  );
}

/** Compact rows for a relation picker: id plus a readable label. */
export type Choice = { id: number; label: string; status?: string };

export async function relationChoices(target: 'services' | 'products' | 'projects'): Promise<Choice[]> {
  if (target === 'services') {
    return query<Choice>(`SELECT id, title AS label FROM services ORDER BY sort_order, id`);
  }
  const labelColumn = target === 'products' ? 'name_en' : 'title_en';
  const fallback = target === 'products' ? 'name_bn' : 'title_bn';
  return query<Choice>(
    `SELECT id, COALESCE(NULLIF(${labelColumn}, ''), NULLIF(${fallback}, ''), '#' || id) AS label, status
       FROM ${target} WHERE status <> 'archived' ORDER BY sort_order, id`,
  );
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export type SaveResult = { ok: true; id: number } | { ok: false; errors: Record<string, string> };

const str = (fd: FormData, name: string) => String(fd.get(name) ?? '').trim();

/** One value per line, blank lines dropped. The same convention the existing service
 *  features field already uses, so an owner who knows one knows the other. */
function lines(fd: FormData, name: string): string[] {
  return String(fd.get(name) ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60);
}

function intList(fd: FormData, name: string): number[] {
  return [
    ...new Set(
      fd
        .getAll(name)
        .flatMap((v) => String(v).split(','))
        .map((v) => Number(v.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].slice(0, 60);
}

/** `label|value` per line → [{label, value}]. Pairs with no label are dropped. */
function facts(fd: FormData, name: string): { label: string; value: string }[] {
  return String(fd.get(name) ?? '')
    .split('\n')
    .map((line) => {
      const [label, ...rest] = line.split('|');
      return { label: (label ?? '').trim(), value: rest.join('|').trim() };
    })
    .filter((f) => f.label && f.value)
    .slice(0, 12);
}

/** `label|https://…` per line. Only https, mailto and tel survive. */
function links(fd: FormData, name: string): { label: string; href: string }[] {
  const safe = new Set(['https:', 'mailto:', 'tel:']);
  return String(fd.get(name) ?? '')
    .split('\n')
    .map((line) => {
      const [label, ...rest] = line.split('|');
      return { label: (label ?? '').trim(), href: rest.join('|').trim() };
    })
    .filter((l) => {
      if (!l.label || !l.href) return false;
      try {
        return safe.has(new URL(l.href).protocol);
      } catch {
        return false;
      }
    })
    .slice(0, 8);
}

export function normaliseSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

function optionalUrl(raw: string): { value: string | null; error?: string } {
  if (!raw) return { value: null };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { value: null, error: 'Enter a full address, starting with https://' };
  }
  if (url.protocol !== 'https:') return { value: null, error: 'Use an https address.' };
  return { value: url.href };
}

/** One column write. Exported because `readFields` hands these back to callers. */
export type Column = { name: string; value: unknown };

function readField(field: Field, fd: FormData, errors: Record<string, string>): Column[] {
  const out: Column[] = [];
  const names = fieldColumns(field);

  switch (field.type) {
    case 'text':
    case 'textarea':
    case 'slug': {
      for (const name of names) {
        let value = str(fd, name);
        if (field.type === 'slug') value = normaliseSlug(value);
        if (field.max && value.length > field.max) value = value.slice(0, field.max);
        out.push({ name, value });
      }
      if (field.required) {
        // A bilingual field needs at least one language; a single field needs its value.
        const filled = out.some((c) => String(c.value).length > 0);
        if (!filled) errors[names[0]] = `${field.label} is required.`;
      }
      break;
    }
    case 'url': {
      const { value, error } = optionalUrl(str(fd, field.name));
      if (error) errors[field.name] = error;
      out.push({ name: field.name, value });
      break;
    }
    case 'list':
      for (const name of names) out.push({ name, value: lines(fd, name) });
      break;
    case 'tags':
      out.push({
        name: field.name,
        value: String(fd.get(field.name) ?? '')
          .split(/[,\n]/)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 40),
      });
      break;
    case 'bool':
      out.push({ name: field.name, value: fd.get(field.name) === 'on' || fd.get(field.name) === 'true' });
      break;
    case 'int': {
      const n = Number(str(fd, field.name));
      out.push({ name: field.name, value: Number.isFinite(n) ? Math.trunc(n) : 0 });
      break;
    }
    case 'select': {
      const value = str(fd, field.name);
      const allowed = field.options?.map((o) => o.value) ?? [];
      out.push({ name: field.name, value: allowed.includes(value) ? value : (allowed[0] ?? '') });
      break;
    }
    case 'media':
    case 'cta':
    case 'relation-one': {
      const n = Number(str(fd, field.name));
      out.push({ name: field.name, value: Number.isInteger(n) && n > 0 ? n : null });
      break;
    }
    case 'media-list':
    case 'relation':
      out.push({ name: field.name, value: intList(fd, field.name) });
      break;
    case 'facts':
      out.push({ name: field.name, value: JSON.stringify(facts(fd, field.name)) });
      break;
    case 'links':
      out.push({ name: field.name, value: JSON.stringify(links(fd, field.name)) });
      break;
    case 'date': {
      const value = str(fd, field.name);
      out.push({ name: field.name, value: value || null });
      break;
    }
  }
  return out;
}

/**
 * Reads a set of field descriptions out of a submitted form into column/value pairs.
 *
 * Exported so the singleton screens (hero, footer, final call to action) go through
 * exactly the same parsing, validation and allow-listing as the collection entities.
 * A second parser would be a second place for a rule such as "only https links" to be
 * forgotten.
 */
export function readFields(fields: readonly Field[], fd: FormData): { columns: Column[]; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const columns: Column[] = [];
  for (const field of fields) columns.push(...readField(field, fd, errors));
  return { columns, errors };
}

/**
 * Validates and writes the live columns. Never touches `published_snapshot`, so a
 * save on a published record changes nothing a visitor can see.
 */
export async function saveRecord(def: EntityDef, id: number | null, fd: FormData): Promise<SaveResult> {
  const errors: Record<string, string> = {};
  const columns: Column[] = [];

  for (const field of allFields(def)) columns.push(...readField(field, fd, errors));

  // The project confidentiality rule is a data rule, not a UI one: a permission flag
  // with no name behind it would fail the table's own CHECK, so catch it here with a
  // sentence the owner can act on.
  if (def.table === 'projects') {
    const permission = columns.find((c) => c.name === 'client_permission')?.value === true;
    const name = String(columns.find((c) => c.name === 'client_name')?.value ?? '');
    if (permission && !name.trim()) {
      errors.client_name = 'Enter the client name, or turn the permission off.';
    }
  }

  if (def.hasSlug) {
    const slug = String(columns.find((c) => c.name === 'slug')?.value ?? '');
    if (!slug) {
      errors.slug = 'A web address is required.';
    } else {
      const clash = await queryOne<{ id: number }>(
        `SELECT id FROM ${def.table} WHERE slug = $1 AND id <> $2`,
        [slug, id ?? 0],
      );
      if (clash) errors.slug = 'Another record already uses that web address.';
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const names = columns.map((c) => c.name);
  const values = columns.map((c) => c.value);

  if (id) {
    const assignments = names.map((n, i) => `${n} = $${i + 2}`).join(', ');
    await query(`UPDATE ${def.table} SET ${assignments}, updated_at = now() WHERE id = $1`, [id, ...values]);
    return { ok: true, id };
  }

  const placeholders = names.map((_, i) => `$${i + 1}`).join(', ');
  const row = await queryOne<{ id: number }>(
    `INSERT INTO ${def.table} (${names.join(', ')}) VALUES (${placeholders}) RETURNING id`,
    values,
  );
  if (!row) return { ok: false, errors: { _form: 'The record could not be created.' } };
  return { ok: true, id: row.id };
}

/**
 * Hard delete. Only ever offered for a record nothing else references; everything else
 * is archived instead, which is why the admin's destructive action is "Archive" on
 * entities other records can point at.
 */
export async function deleteRecord(def: EntityDef, id: number): Promise<void> {
  await query(`DELETE FROM ${def.table} WHERE id = $1`, [id]);
}

/** Duplicates a record as a fresh draft, with a free slug. */
export async function duplicateRecord(def: EntityDef, id: number): Promise<number | null> {
  const row = await getRecord(def, id);
  if (!row) return null;

  const skip = new Set(['id', 'created_at', 'updated_at', 'published_at', 'published_snapshot', 'status']);
  const names: string[] = [];
  const values: unknown[] = [];
  for (const [name, value] of Object.entries(row)) {
    if (skip.has(name)) continue;
    names.push(name);
    values.push(name === 'slug' ? `${String(value ?? '')}-copy-${Date.now().toString(36)}`.slice(0, 90) : value);
  }
  names.push('status');
  values.push('draft');

  const created = await queryOne<{ id: number }>(
    `INSERT INTO ${def.table} (${names.join(', ')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    values,
  );
  return created?.id ?? null;
}
