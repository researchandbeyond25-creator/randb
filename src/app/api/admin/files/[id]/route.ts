import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { getCurrentAdmin } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { getObjectStream, storageProvider } from '@/lib/storage';
import { resolveStoredPath } from '@/lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function download(stream: ReadableStream, size: number | undefined, originalName: string): Response {
  const asciiName = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const headers: Record<string, string> = {
    // Always sent as an opaque download; a stored type is never echoed back as the
    // response type, so the browser cannot be talked into rendering the file.
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(originalName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (size !== undefined) headers['Content-Length'] = String(size);
  return new Response(stream, { headers });
}

// Uploaded client files are private: only a signed-in admin can download them.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response('Not signed in', { status: 401 });

  const { id } = await params;
  const file = await queryOne<{ original_name: string; stored_name: string; mime_type: string }>(
    'SELECT original_name, stored_name, mime_type FROM inquiry_files WHERE id = $1',
    [Number(id) || 0],
  );
  if (!file) return new Response('File not found', { status: 404 });

  // With R2 configured, look for the object first and fall back to local storage, so
  // attachments saved before the move keep downloading from disk.
  if (storageProvider() === 'r2') {
    let object: Awaited<ReturnType<typeof getObjectStream>> = null;
    try {
      object = await getObjectStream(file.stored_name);
    } catch {
      return new Response('File is temporarily unavailable', { status: 502 });
    }
    if (object) return download(object.stream, object.size || undefined, file.original_name);
  }

  const fullPath = resolveStoredPath(file.stored_name);
  if (!fullPath) return new Response('File not found', { status: 404 });

  let size: number;
  try {
    size = (await stat(fullPath)).size;
  } catch {
    return new Response('File is missing from storage', { status: 404 });
  }

  const stream = Readable.toWeb(createReadStream(fullPath)) as ReadableStream;
  return download(stream, size, file.original_name);
}
