import { query, queryOne } from '../db';
import type { Lang } from '../i18n';
import { pick } from '../i18n';
import type { MediaRef } from '../content/types';
import {
  buildObjectKey,
  deleteObject,
  isSafeObjectKey,
  sha256,
  storageProvider,
} from '../storage';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { uploadRoot } from '../uploads';
import { processWebsiteImage } from './image-pipeline';

/**
 * GP-04 — the central Media Library.
 *
 * Two rules shape this module, and both are about not leaking:
 *
 *  1. **Website media lives in its own namespace.** Every object key starts
 *     `media/`; inquiry attachments keep their own prefix. The two never share a
 *     folder, so a path guessed in one can never resolve into the other, and the
 *     reference-aware delete below can never reach a client's file.
 *
 *  2. **An asset is private until a published record uses it.** There is no "public"
 *     flag on a media row to get out of step with reality. `published_media` is a view
 *     derived from the published snapshots, and the public delivery route asks it on
 *     every request. Unpublishing a product takes its screenshots offline in the same
 *     statement, with nothing else to remember.
 *
 * What is deliberately NOT here: any public upload path. Uploading is an authenticated
 * admin action, and `PUBLIC_UPLOADS_ENABLED` is untouched by this module.
 */

export type MediaKind = 'image' | 'document' | 'video';

/** One stored rendition of an image. `key` is an object key, never a public URL. */
export type MediaDerivative = { w: number; h: number; key: string; bytes: number };

export type MediaRow = {
  id: number;
  storage_key: string | null;
  kind: MediaKind;
  external_url: string | null;
  original_name: string;
  title: string;
  alt_bn: string;
  alt_en: string;
  caption_bn: string;
  caption_en: string;
  folder: string;
  mime_type: string;
  size_bytes: string | number;
  width: number | null;
  height: number | null;
  checksum: string | null;
  /** Smaller renditions for `srcset`, narrowest first. Empty for pre-GP-04A assets. */
  derivatives: MediaDerivative[];
  created_at: Date;
  updated_at: Date;
};

// ---------------------------------------------------------------------------
// What may be stored
// ---------------------------------------------------------------------------

/**
 * The allow-list, by actual file content rather than by name.
 *
 * SVG is absent on purpose: an SVG is a document that can carry script, and serving
 * one from the site's own origin would hand an attacker a same-origin script. There is
 * no safe-SVG sanitiser in this codebase, so the format is refused rather than
 * half-handled. HTML, JavaScript and every executable container are refused for the
 * same reason.
 */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'] as const;
const DOC_TYPES = ['application/pdf'] as const;

export const ACCEPTED_MIME: readonly string[] = [...IMAGE_TYPES, ...DOC_TYPES];
export const ACCEPTED_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'pdf'];

export function maxMediaBytes(): number {
  const mb = Number(process.env.MAX_MEDIA_MB || 10);
  return Math.floor((Number.isFinite(mb) && mb > 0 ? Math.min(mb, 25) : 10) * 1024 * 1024);
}

/**
 * Identifies a file from its leading bytes. The browser's `file.type` and the file's
 * extension are both caller-controlled, so neither decides what is stored: they are
 * only checked for agreement with what the bytes actually say.
 */
export function sniffType(buf: Buffer): { mime: string; kind: MediaKind } | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => buf[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', kind: 'image' };
  if (starts(0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', kind: 'image' };
  if (starts(0x47, 0x49, 0x46, 0x38)) return { mime: 'image/gif', kind: 'image' };
  if (starts(0x25, 0x50, 0x44, 0x46)) return { mime: 'application/pdf', kind: 'document' };
  if (buf.length > 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { mime: 'image/webp', kind: 'image' };
  }
  // ISO-BMFF: AVIF and HEIF share the container; only AVIF brands are accepted.
  if (buf.length > 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('latin1');
    if (brand === 'avif' || brand === 'avis') return { mime: 'image/avif', kind: 'image' };
  }
  return null;
}

/**
 * `usage` is set when the refusal is about what the asset is attached to rather than
 * about the file itself, so the screen can list the records involved.
 */
export type UploadRejection = { ok: false; error: string; usage?: MediaUsage[] };
export type UploadAccepted = { ok: true; buffer: Buffer; mime: string; kind: MediaKind; extension: string };

const EXT_FOR_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
};

export async function checkMediaUpload(file: File): Promise<UploadAccepted | UploadRejection> {
  if (!file || file.size === 0) return { ok: false, error: 'Choose a file to upload.' };
  const limit = maxMediaBytes();
  if (file.size > limit) {
    return { ok: false, error: `That file is larger than the ${Math.round(limit / 1024 / 1024)} MB limit.` };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffType(buffer);
  if (!sniffed) {
    return {
      ok: false,
      error: 'That file type is not accepted. Use PNG, JPEG, WebP, GIF, AVIF or PDF. SVG is refused because it can carry script.',
    };
  }
  if (!ACCEPTED_MIME.includes(sniffed.mime)) {
    return { ok: false, error: 'That file type is not accepted.' };
  }

  // The name must agree with the content. A PDF named .png is a sign of something
  // being smuggled past a name-based check somewhere else, so it is refused outright.
  const named = path.extname(file.name).slice(1).toLowerCase();
  const expected = EXT_FOR_MIME[sniffed.mime];
  const agrees = named === expected || (expected === 'jpg' && named === 'jpeg');
  if (named && !agrees) {
    return { ok: false, error: `The file is a ${expected.toUpperCase()} but is named .${named}. Rename it and try again.` };
  }

  return { ok: true, buffer, mime: sniffed.mime, kind: sniffed.kind, extension: expected };
}

/**
 * GP-04A: the header-parsing dimension reader that used to live here is gone.
 *
 * It guessed width and height from the first bytes of a file, which was approximate at
 * best — it could not see an EXIF orientation tag, so a portrait phone photo was
 * recorded with its dimensions transposed. Every image now passes through
 * `image-pipeline.ts`, which decodes it and reports the dimensions of the bytes that
 * were actually stored. Leaving the old reader in place would only invite a future
 * caller to take the inaccurate answer.
 */

export const MEDIA_PREFIX = 'media';

export const MEDIA_FOLDERS = [
  'general',
  'products',
  'projects',
  'case-studies',
  'team',
  'technology',
  'brand',
  'documents',
] as const;

export function isMediaFolder(value: string): value is (typeof MEDIA_FOLDERS)[number] {
  return (MEDIA_FOLDERS as readonly string[]).includes(value);
}

/** Writes bytes at an exact key, for both storage backends. */
async function writeObjectAtKey(key: string, buffer: Buffer, mime: string): Promise<void> {
  if (!isSafeObjectKey(key)) throw new Error('Refusing to write an unsafe media key');
  if (storageProvider() === 'r2') {
    const { putObject } = await import('../storage');
    await putObject(key, buffer, { contentType: mime, metadata: { namespace: MEDIA_PREFIX } });
    return;
  }
  const full = path.join(uploadRoot(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buffer);
}

async function writeMediaObject(folder: string, originalName: string, buffer: Buffer, mime: string): Promise<string> {
  const prefix = `${MEDIA_PREFIX}/${isMediaFolder(folder) ? folder : 'general'}`;
  const key =
    storageProvider() === 'r2'
      ? buildObjectKey(prefix, originalName)
      : `${prefix}/${crypto.randomBytes(16).toString('hex')}-${
          originalName.replace(/[^A-Za-z0-9._-]/g, '_').replace(/_{2,}/g, '_').slice(-80) || 'file'
        }`;
  await writeObjectAtKey(key, buffer, mime);
  return key;
}

async function removeMediaObject(key: string): Promise<void> {
  if (!isSafeObjectKey(key)) return;
  if (storageProvider() === 'r2') {
    await deleteObject(key);
    return;
  }
  const root = uploadRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) return;
  await rm(full, { force: true });
}

/**
 * Writes an image's smaller renditions beside the primary object.
 *
 * Each rendition is a sibling key with a `-<width>w.webp` tail, so a rendition can
 * never land outside the namespace its primary lives in, and the returned list is what
 * goes in the row. On any failure the renditions written so far are removed: a
 * rendition the row does not list is unreachable, and unreachable bytes in the bucket
 * are exactly what the compensating cleanup elsewhere in this file exists to prevent.
 */
async function writeDerivatives(
  primaryKey: string,
  derivatives: { width: number; height: number; buffer: Buffer; bytes: number }[],
): Promise<MediaDerivative[]> {
  const stem = primaryKey.replace(/\.[A-Za-z0-9]+$/, '');
  const written: MediaDerivative[] = [];
  try {
    for (const d of derivatives) {
      const key = `${stem}-${d.width}w.webp`;
      if (!isSafeObjectKey(key)) throw new Error('Refusing to write an unsafe rendition key');
      await writeObjectAtKey(key, d.buffer, 'image/webp');
      written.push({ w: d.width, h: d.height, key, bytes: d.bytes });
    }
    return written;
  } catch (err) {
    await Promise.all(written.map((d) => removeMediaObject(d.key).catch(() => {})));
    throw err;
  }
}

/** Removes every rendition listed on a row. Missing objects are not an error. */
async function removeDerivatives(derivatives: MediaDerivative[] | null | undefined): Promise<void> {
  await Promise.all((derivatives ?? []).map((d) => removeMediaObject(d.key).catch(() => {})));
}

type Prepared = {
  ok: true;
  buffer: Buffer;
  mime: string;
  width: number | null;
  height: number | null;
  derivatives: { width: number; height: number; buffer: Buffer; bytes: number }[];
  /** The name the object key is built from, with the extension the bytes now are. */
  storedName: (originalName: string) => string;
};

/**
 * Turns a checked upload into the bytes that will actually be stored.
 *
 * An image is decoded, straightened, stripped of metadata, bounded and re-encoded (see
 * `image-pipeline.ts`). A PDF is passed through untouched: there is no safe
 * re-encoding of a document in this codebase, and rewriting one would risk breaking a
 * file the owner needs to stay exactly as issued.
 *
 * The original bytes are deliberately discarded rather than kept alongside. Keeping an
 * original is how an EXIF-bearing file ends up reachable from a public route months
 * later, and nothing in the product needs it.
 */
async function prepareForStorage(checked: UploadAccepted): Promise<Prepared | UploadRejection> {
  if (checked.kind !== 'image') {
    return {
      ok: true,
      buffer: checked.buffer,
      mime: checked.mime,
      width: null,
      height: null,
      derivatives: [],
      storedName: (name) => name,
    };
  }

  const processed = await processWebsiteImage(checked.buffer, checked.mime);
  if (!processed.ok) return processed;
  const image = processed.image;

  return {
    ok: true,
    buffer: image.buffer,
    mime: image.mime,
    width: image.width,
    height: image.height,
    derivatives: image.derivatives,
    // The stored bytes are WebP whatever arrived, so the key has to say so; a key
    // ending `.png` that holds WebP would mislead every tool that reads the bucket.
    storedName: (name) => `${name.replace(/\.[A-Za-z0-9]+$/, '') || 'image'}.${image.extension}`,
  };
}

export type NewMediaInput = {
  file: File;
  folder: string;
  title: string;
  alt_bn: string;
  alt_en: string;
  caption_bn?: string;
  caption_en?: string;
};

/**
 * Stores the object, then the row. If the row fails to write, the object is removed
 * again — a stored file with no metadata row would be invisible to the library and
 * impossible to clean up through it.
 */
export async function createMediaFromUpload(input: NewMediaInput): Promise<{ ok: true; id: number } | UploadRejection> {
  const checked = await checkMediaUpload(input.file);
  if (!checked.ok) return checked;

  const originalName = path.basename(input.file.name).slice(0, 120) || `file.${checked.extension}`;

  // Images go through the shared pipeline; documents are stored as they arrived. Only
  // the processed bytes are ever written, so there is no unprocessed original sitting
  // in the bucket for a public route to reach.
  const prepared = await prepareForStorage(checked);
  if (!prepared.ok) return prepared;

  const key = await writeMediaObject(input.folder, prepared.storedName(originalName), prepared.buffer, prepared.mime);
  let derivatives: MediaDerivative[] = [];

  try {
    derivatives = await writeDerivatives(key, prepared.derivatives);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO media_assets
         (storage_key, kind, original_name, title, alt_bn, alt_en, caption_bn, caption_en,
          folder, mime_type, size_bytes, width, height, checksum, derivatives)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id`,
      [
        key,
        checked.kind,
        originalName,
        input.title.trim(),
        input.alt_bn.trim(),
        input.alt_en.trim(),
        (input.caption_bn ?? '').trim(),
        (input.caption_en ?? '').trim(),
        isMediaFolder(input.folder) ? input.folder : 'general',
        prepared.mime,
        prepared.buffer.byteLength,
        prepared.width,
        prepared.height,
        sha256(prepared.buffer),
        JSON.stringify(derivatives),
      ],
    );
    if (!row) throw new Error('insert returned no row');
    return { ok: true, id: row.id };
  } catch (err) {
    await removeDerivatives(derivatives);
    await removeMediaObject(key).catch(() => {
      console.error('[media] an uploaded object could not be cleaned up after a failed insert');
    });
    throw err;
  }
}

/**
 * Registers an approved external video URL. Large video is not stored in the bucket:
 * the brief prefers an approved external player, and nothing is fetched from the URL
 * server-side, so this cannot be turned into a request-forgery primitive.
 */
const VIDEO_HOSTS = ['youtube.com', 'www.youtube.com', 'youtu.be', 'player.vimeo.com', 'vimeo.com'];

export function checkVideoUrl(raw: string): { ok: true; url: string } | UploadRejection {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: 'Enter a full video URL, starting with https://' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'A video URL must use https.' };
  if (!VIDEO_HOSTS.includes(url.hostname)) {
    return { ok: false, error: `Videos are accepted from YouTube and Vimeo only. ${url.hostname} is not on that list.` };
  }
  return { ok: true, url: url.href };
}

export async function createVideoReference(input: {
  url: string;
  title: string;
  alt_bn: string;
  alt_en: string;
}): Promise<{ ok: true; id: number } | UploadRejection> {
  const checked = checkVideoUrl(input.url);
  if (!checked.ok) return checked;
  const row = await queryOne<{ id: number }>(
    `INSERT INTO media_assets (kind, external_url, original_name, title, alt_bn, alt_en, folder, mime_type)
     VALUES ('video', $1, $2, $3, $4, $5, 'general', 'text/html') RETURNING id`,
    [checked.url, new URL(checked.url).hostname, input.title.trim(), input.alt_bn.trim(), input.alt_en.trim()],
  );
  if (!row) throw new Error('insert returned no row');
  return { ok: true, id: row.id };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export type MediaListQuery = {
  search?: string;
  folder?: string;
  kind?: string;
  page?: number;
  perPage?: number;
};

export type MediaListResult = {
  rows: (MediaRow & { usage_count: number })[];
  total: number;
  page: number;
  perPage: number;
  pages: number;
};

export async function listMedia(q: MediaListQuery = {}): Promise<MediaListResult> {
  const perPage = Math.min(Math.max(q.perPage ?? 24, 6), 96);
  const page = Math.max(q.page ?? 1, 1);

  const where: string[] = [];
  const params: unknown[] = [];
  if (q.search?.trim()) {
    params.push(`%${q.search.trim()}%`);
    where.push(`(m.title ILIKE $${params.length} OR m.original_name ILIKE $${params.length}
                 OR m.alt_en ILIKE $${params.length} OR m.alt_bn ILIKE $${params.length})`);
  }
  if (q.folder && isMediaFolder(q.folder)) {
    params.push(q.folder);
    where.push(`m.folder = $${params.length}`);
  }
  if (q.kind === 'image' || q.kind === 'document' || q.kind === 'video') {
    params.push(q.kind);
    where.push(`m.kind = $${params.length}`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM media_assets m ${clause}`, params);
  const total = totalRow?.n ?? 0;

  const rows = await query<MediaRow & { usage_count: number }>(
    `SELECT m.*, (SELECT count(*)::int FROM media_usage u WHERE u.media_id = m.id) AS usage_count
       FROM media_assets m
       ${clause}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`,
    params,
  );

  return { rows, total, page, perPage, pages: Math.max(Math.ceil(total / perPage), 1) };
}

export async function getMedia(id: number): Promise<MediaRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryOne<MediaRow>('SELECT * FROM media_assets WHERE id = $1', [id]);
}

export async function getMediaMany(ids: readonly number[]): Promise<Map<number, MediaRow>> {
  const clean = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
  if (!clean.length) return new Map();
  const rows = await query<MediaRow>('SELECT * FROM media_assets WHERE id = ANY($1::int[])', [clean]);
  return new Map(rows.map((r) => [r.id, r]));
}

export type MediaUsage = { media_id: number; entity: string; entity_id: number; field: string };

export async function mediaUsage(id: number): Promise<MediaUsage[]> {
  return query<MediaUsage>('SELECT * FROM media_usage WHERE media_id = $1 ORDER BY entity, entity_id', [id]);
}

/** Is this asset allowed to be served to an anonymous visitor right now? */
export async function isMediaPublic(id: number): Promise<boolean> {
  const row = await queryOne<{ n: number }>('SELECT count(*)::int AS n FROM published_media WHERE media_id = $1', [id]);
  return (row?.n ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Updating and deleting
// ---------------------------------------------------------------------------

export async function updateMedia(
  id: number,
  patch: { title: string; alt_bn: string; alt_en: string; caption_bn: string; caption_en: string; folder: string },
): Promise<void> {
  await query(
    `UPDATE media_assets
        SET title = $2, alt_bn = $3, alt_en = $4, caption_bn = $5, caption_en = $6,
            folder = $7, updated_at = now()
      WHERE id = $1`,
    [
      id,
      patch.title.trim(),
      patch.alt_bn.trim(),
      patch.alt_en.trim(),
      patch.caption_bn.trim(),
      patch.caption_en.trim(),
      isMediaFolder(patch.folder) ? patch.folder : 'general',
    ],
  );
}

/** Swaps the stored file, keeping the row, its id and every reference to it. */
export async function replaceMediaFile(id: number, file: File): Promise<{ ok: true } | UploadRejection> {
  const existing = await getMedia(id);
  if (!existing) return { ok: false, error: 'That media item no longer exists.' };
  if (!existing.storage_key) return { ok: false, error: 'An external video reference has no file to replace.' };

  const checked = await checkMediaUpload(file);
  if (!checked.ok) return checked;
  if (checked.kind !== existing.kind) {
    return { ok: false, error: `This item is a ${existing.kind}; the replacement is a ${checked.kind}.` };
  }

  // GP-04A FIX-02 — replacement does not bypass publication.
  //
  // Every other content change in this system reaches the public only when the owner
  // publishes it: the public reads `published_snapshot`, never the live row. Swapping
  // the bytes behind a media id was the one exception. A record's snapshot stores the
  // media *id*, and `published_media` grants access by id, so replacing the file under
  // a published asset changed what every visitor saw the instant it was uploaded —
  // no publish, no preview, no way to review it first, and no way back.
  //
  // That is an isolation defect, not a convenience: it means an image can go live on
  // the public site without passing through the step that exists to stop exactly that.
  // So an in-use published asset is refused here, the same way `deleteMedia` refuses
  // one, and the owner is told the route that does respect the lifecycle — upload the
  // new image, point the record at it, then publish the record.
  if (await isMediaPublic(id)) {
    const usage = await mediaUsage(id);
    return {
      ok: false,
      error:
        'This image is live on the website, so replacing the file would change the public site immediately, without publishing. ' +
        'Upload the new image as a separate item, point the record at it, then publish that record.',
      usage,
    };
  }

  const originalName = path.basename(file.name).slice(0, 120) || existing.original_name;
  const prepared = await prepareForStorage(checked);
  if (!prepared.ok) return prepared;

  const newKey = await writeMediaObject(existing.folder, prepared.storedName(originalName), prepared.buffer, prepared.mime);
  let derivatives: MediaDerivative[] = [];

  try {
    derivatives = await writeDerivatives(newKey, prepared.derivatives);
    await query(
      `UPDATE media_assets
          SET storage_key = $2, original_name = $3, mime_type = $4, size_bytes = $5,
              width = $6, height = $7, checksum = $8, derivatives = $9, updated_at = now()
        WHERE id = $1`,
      [
        id,
        newKey,
        originalName,
        prepared.mime,
        prepared.buffer.byteLength,
        prepared.width,
        prepared.height,
        sha256(prepared.buffer),
        JSON.stringify(derivatives),
      ],
    );
  } catch (err) {
    await removeDerivatives(derivatives);
    await removeMediaObject(newKey).catch(() => {});
    throw err;
  }

  // The old object and its renditions go only after the row points at the new ones, so
  // a failure here leaves orphan files rather than a row pointing at nothing.
  await removeDerivatives(existing.derivatives);
  await removeMediaObject(existing.storage_key).catch(() => {
    console.error('[media] the replaced object could not be removed from storage');
  });
  return { ok: true };
}

export type DeleteResult = { ok: true } | { ok: false; error: string; usage?: MediaUsage[] };

/**
 * Reference-aware delete. An asset a record still points at is refused, with the list
 * of what is using it, rather than deleted and leaving a broken reference behind.
 */
export async function deleteMedia(id: number): Promise<DeleteResult> {
  const row = await getMedia(id);
  if (!row) return { ok: false, error: 'That media item no longer exists.' };

  const usage = await mediaUsage(id);
  if (usage.length) {
    return {
      ok: false,
      error: `This item is used by ${usage.length} record${usage.length === 1 ? '' : 's'}. Remove it there first.`,
      usage,
    };
  }

  await query('DELETE FROM media_assets WHERE id = $1', [id]);
  if (row.storage_key) {
    await removeMediaObject(row.storage_key).catch(() => {
      console.error(`[media] media_assets row ${id} was deleted but its object could not be removed`);
    });
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

/** The public delivery URL for an asset. Authorisation happens in the route. */
export function mediaUrl(id: number): string {
  return `/api/media/${id}`;
}

/** Turns a row into the MediaRef shape every presentation component expects. */
export function toMediaRef(row: MediaRow | undefined | null, lang: Lang): MediaRef | null {
  if (!row) return null;
  const alt = pick(lang, row.alt_bn, row.alt_en);
  // The full-size image is included as its own candidate so the browser can still
  // choose it on a wide screen; without it the widest option would be a rendition.
  const renditions = row.external_url ? [] : (row.derivatives ?? []);
  const candidates = [
    ...renditions.map((d) => `${mediaUrl(row.id)}?w=${d.w} ${d.w}w`),
    ...(row.width ? [`${mediaUrl(row.id)} ${row.width}w`] : []),
  ];

  return {
    id: String(row.id),
    url: row.external_url ?? mediaUrl(row.id),
    alt,
    decorative: alt.trim() === '',
    width: row.width ?? undefined,
    height: row.height ?? undefined,
    srcset: candidates.length > 1 ? candidates.join(', ') : undefined,
  };
}

/** Several refs in the order the ids were given, skipping any that no longer exist. */
export function toMediaRefs(ids: readonly number[], map: Map<number, MediaRow>, lang: Lang): MediaRef[] {
  return ids.map((id) => toMediaRef(map.get(id), lang)).filter((r): r is MediaRef => r !== null);
}
