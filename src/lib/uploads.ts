import crypto from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDict, type Lang } from './i18n';
import { ALLOWED_EXTENSIONS, MAX_FILES } from './options';
import { buildObjectKey, deleteObjects, putObject, storageProvider } from './storage';

export function uploadRoot(): string {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR || './storage/uploads');
}

export function publicUploadsEnabled(): boolean {
  return process.env.PUBLIC_UPLOADS_ENABLED === 'true';
}

export function maxUploadBytes(): number {
  const mb = Number(process.env.MAX_UPLOAD_MB || 25);
  return Math.floor((Number.isFinite(mb) && mb > 0 ? Math.min(mb, 25) : 25) * 1024 * 1024);
}

export function extensionOf(name: string): string {
  const ext = path.extname(name).slice(1).toLowerCase();
  return ext;
}

/** Keep a readable but safe version of the original file name. */
export function safeFileName(name: string): string {
  const base = path.basename(name).normalize('NFC');
  // \p{M} keeps combining marks, which Bangla vowel signs (কার) and hasanta rely on
  const cleaned = base.replace(/[^\p{L}\p{M}\p{N}._ -]/gu, '_').replace(/\s+/g, ' ').trim();
  return (cleaned || 'file').slice(0, 120);
}

export type UploadCheck = { ok: true; files: File[] } | { ok: false; error: string };

export function checkUploads(entries: FormDataEntryValue[], lang: Lang = 'bn'): UploadCheck {
  const m = getDict(lang).api;
  const files = entries.filter((v): v is File => typeof v !== 'string' && v.size > 0);
  if (files.length > MAX_FILES) return { ok: false, error: m.tooManyFiles(String(MAX_FILES)) };
  const total = files.reduce((sum, f) => sum + f.size, 0);
  const limit = maxUploadBytes();
  if (total > limit) return { ok: false, error: m.tooBig(String(Math.round(limit / 1024 / 1024))) };
  for (const f of files) {
    if (!ALLOWED_EXTENSIONS.includes(extensionOf(f.name))) return { ok: false, error: m.badType(safeFileName(f.name)) };
  }
  return { ok: true, files };
}

export type SavedFile = { original_name: string; stored_name: string; mime_type: string; size_bytes: number };

/**
 * Saves files with the configured storage provider and returns the metadata rows.
 *
 * `stored_name` is a path relative to UPLOAD_DIR for local storage, or an R2 object key.
 * Both have the same shape, so `inquiry_files` stores either without a schema change.
 */
export async function saveUploads(folder: string, files: File[]): Promise<SavedFile[]> {
  if (!files.length) return [];
  if (storageProvider() === 'r2') return saveUploadsToR2(folder, files);
  return saveUploadsToDisk(folder, files);
}

/** Uploads to the private R2 bucket. On a partial failure the already-written objects are removed. */
async function saveUploadsToR2(folder: string, files: File[]): Promise<SavedFile[]> {
  const saved: SavedFile[] = [];
  try {
    for (const file of files) {
      const original = safeFileName(file.name);
      const key = buildObjectKey(folder, original);
      const body = Buffer.from(await file.arrayBuffer());
      // The extension was already checked against the allow-list; a client-supplied
      // content type is not trusted as the stored type.
      await putObject(key, body, {
        contentType: 'application/octet-stream',
        metadata: { originalext: extensionOf(original) || 'bin' },
      });
      saved.push({
        original_name: original,
        stored_name: key,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
      });
    }
  } catch (err) {
    const { failed } = await deleteObjects(saved.map((f) => f.stored_name));
    if (failed.length) console.error(`[uploads] ${failed.length} R2 object(s) left behind after a failed upload`);
    throw err;
  }
  return saved;
}

async function saveUploadsToDisk(folder: string, files: File[]): Promise<SavedFile[]> {
  const dir = path.join(uploadRoot(), folder);
  await mkdir(dir, { recursive: true });
  const saved: SavedFile[] = [];
  for (const file of files) {
    const original = safeFileName(file.name);
    const storedBase = `${crypto.randomBytes(8).toString('hex')}-${original.replace(/[^A-Za-z0-9._-]/g, '_')}`;
    await writeFile(path.join(dir, storedBase), Buffer.from(await file.arrayBuffer()));
    saved.push({
      original_name: original,
      stored_name: `${folder}/${storedBase}`,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
    });
  }
  return saved;
}

/** Resolves a stored name to an absolute path, refusing anything outside UPLOAD_DIR. */
export function resolveStoredPath(storedName: string): string | null {
  const root = uploadRoot();
  const full = path.resolve(root, storedName);
  return full.startsWith(root + path.sep) ? full : null;
}

export async function removeUploadFolder(folder: string): Promise<void> {
  const full = resolveStoredPath(folder);
  if (full) await rm(full, { recursive: true, force: true });
}

/**
 * Compensating cleanup for a database transaction that failed after the files were
 * already stored, so a saved object can never be left without a metadata row.
 *
 * For R2 only the exact keys that were written are deleted — nothing is listed and no
 * prefix is swept, so unrelated objects cannot be touched.
 */
export async function discardSavedUploads(folder: string, saved: SavedFile[]): Promise<void> {
  if (storageProvider() === 'r2') {
    if (!saved.length) return;
    const { failed } = await deleteObjects(saved.map((f) => f.stored_name));
    if (failed.length) {
      console.error(`[uploads] ${failed.length} R2 object(s) could not be cleaned up and are now untracked`);
    }
    return;
  }
  await removeUploadFolder(folder);
}
