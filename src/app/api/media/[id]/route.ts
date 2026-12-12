import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { getCurrentAdmin } from '@/lib/auth';
import { getMedia, isMediaPublic } from '@/lib/cms/media';
import { getObjectStream, storageProvider } from '@/lib/storage';
import { uploadRoot } from '@/lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GP-04 — controlled delivery for website media.
 *
 * This is the only way a stored media file reaches a browser, and it answers one
 * question per request: *is this asset referenced by something that is published right
 * now?* The answer comes from the `published_media` view, which is derived from the
 * published snapshots — so a draft's images are not fetchable, and unpublishing a
 * record takes its images offline in the same statement that unpublished it. Knowing
 * the id, or holding an old URL, is not authorisation.
 *
 * A signed-in administrator can fetch any asset, which is what makes the library's
 * previews and the draft editors work.
 *
 * Unlike the inquiry-attachment route, which forces every file to download as an
 * opaque octet-stream, this route serves images inline — that is the point of it. The
 * safety that buys back comes from the upload side: only formats verified by their
 * leading bytes are ever stored, SVG and HTML are refused outright, and the type sent
 * here is the one this server determined from the content, never one a client supplied.
 * `nosniff` keeps the browser from second-guessing it.
 */

const INLINE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return new Response('Not found', { status: 404 });

  const row = await getMedia(id);
  if (!row) return new Response('Not found', { status: 404 });

  // An external video reference has no bytes here; the player embeds the URL directly.
  if (!row.storage_key) return new Response('Not found', { status: 404 });

  const admin = await getCurrentAdmin();
  const isPublic = await isMediaPublic(id);
  if (!admin && !isPublic) {
    // Deliberately 404, not 403: a private asset should not confirm that it exists.
    return new Response('Not found', { status: 404 });
  }

  // GP-04A FIX-02 - `?w=` selects a stored rendition.
  //
  // The width is matched against the renditions this row actually lists; it is never
  // used to build a key, so a crafted value cannot reach another object, and an
  // unknown width falls back to the full-size image rather than erroring. Crucially
  // the permission check above has already run, so a rendition is exactly as private
  // as the asset it belongs to: draft media stays unreachable at every width.
  const wanted = Number(new URL(request.url).searchParams.get('w'));
  const rendition =
    Number.isInteger(wanted) && wanted > 0
      ? (row.derivatives ?? []).find((d) => d.w === wanted) ?? null
      : null;

  const servedKey = rendition?.key ?? row.storage_key;
  const servedMime = rendition ? 'image/webp' : row.mime_type;

  const inline = INLINE_TYPES.has(servedMime);
  const asciiName = row.original_name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const headers: Record<string, string> = {
    'Content-Type': inline ? servedMime : 'application/octet-stream',
    'Content-Disposition': inline
      ? `inline; filename="${asciiName}"`
      : `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(row.original_name)}`,
    'X-Content-Type-Options': 'nosniff',
    // Published media may be cached by the browser; anything served because the
    // requester is an admin must not be, or a cache could outlive the permission.
    'Cache-Control': isPublic ? 'public, max-age=300, stale-while-revalidate=86400' : 'private, no-store',
  };
  // The ETag has to distinguish renditions, or a cache could answer a request for
  // one width with the bytes of another.
  if (row.checksum) {
    headers.ETag = `"${row.checksum.slice(0, 32)}${rendition ? `-${rendition.w}w` : ''}"`;
  }

  if (storageProvider() === 'r2') {
    let object: Awaited<ReturnType<typeof getObjectStream>> = null;
    try {
      object = await getObjectStream(servedKey);
    } catch {
      return new Response('Temporarily unavailable', { status: 502 });
    }
    if (object) {
      if (object.size) headers['Content-Length'] = String(object.size);
      return new Response(object.stream, { headers });
    }
    return new Response('Not found', { status: 404 });
  }

  const root = uploadRoot();
  const full = path.resolve(root, servedKey);
  if (!full.startsWith(root + path.sep)) return new Response('Not found', { status: 404 });

  let size: number;
  try {
    size = (await stat(full)).size;
  } catch {
    return new Response('Not found', { status: 404 });
  }
  headers['Content-Length'] = String(size);
  return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, { headers });
}
