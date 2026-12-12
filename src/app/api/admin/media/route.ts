import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth';
import { listMedia, mediaUrl } from '@/lib/cms/media';

/**
 * GP-04 — the media browser's data source.
 *
 * Admin-only, and deliberately thin: it returns the same rows the library screen
 * shows, so the picker inside a content form and the library itself cannot disagree
 * about what exists. No write method is exposed here — uploading, replacing and
 * deleting all go through server actions, which keeps those operations inside the
 * session handling the rest of the panel already has.
 */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    // 404 rather than 401: an unauthenticated caller learns nothing about whether an
    // admin media endpoint exists here.
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const url = new URL(request.url);
  const kind = url.searchParams.get('kind') ?? undefined;
  const pageParam = Number(url.searchParams.get('page'));

  const result = await listMedia({
    search: url.searchParams.get('q') ?? undefined,
    kind,
    folder: url.searchParams.get('folder') ?? undefined,
    page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1,
    perPage: 48,
  });

  return NextResponse.json(
    {
      total: result.total,
      page: result.page,
      pages: result.pages,
      items: result.rows.map((m) => ({
        id: m.id,
        kind: m.kind,
        title: m.title,
        originalName: m.original_name,
        folder: m.folder,
        altBn: m.alt_bn,
        altEn: m.alt_en,
        width: m.width,
        height: m.height,
        usageCount: m.usage_count,
        url: m.kind === 'video' ? m.external_url : mediaUrl(m.id),
        thumb: m.kind === 'image' ? mediaUrl(m.id) : null,
      })),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
