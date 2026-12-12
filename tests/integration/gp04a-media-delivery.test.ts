import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/media/[id]/route';
import { getCurrentAdmin } from '@/lib/auth';
import { getMedia, isMediaPublic } from '@/lib/cms/media';
import { restoreEnv } from '../setup/env';

/**
 * GP-04A-R FIX-02 — the public delivery route, including `?w=` rendition selection.
 *
 * The route is exercised directly with mocked storage and mocked permission answers,
 * which is the only way to assert the *combination* that matters: a rendition must be
 * exactly as private as the asset it belongs to. An end-to-end test can show that a
 * published image loads; it cannot cheaply show that every width of an unpublished one
 * is unreachable, which is the property with consequences.
 */

vi.mock('@/lib/auth', () => ({ getCurrentAdmin: vi.fn(), requireAdmin: vi.fn() }));
vi.mock('@/lib/cms/media', () => ({ getMedia: vi.fn(), isMediaPublic: vi.fn() }));
vi.mock('@/lib/storage', () => ({
  storageProvider: () => 'r2',
  getObjectStream: vi.fn(),
}));

const { getObjectStream } = await import('@/lib/storage');

const ROW = {
  id: 7,
  storage_key: 'media/products/abc-photo.webp',
  kind: 'image' as const,
  external_url: null,
  original_name: 'photo.webp',
  title: 'A product photo',
  alt_bn: '',
  alt_en: '',
  caption_bn: '',
  caption_en: '',
  folder: 'products',
  mime_type: 'image/webp',
  size_bytes: 100_000,
  width: 2400,
  height: 1600,
  checksum: 'a'.repeat(64),
  derivatives: [
    { w: 480, h: 320, key: 'media/products/abc-photo-480w.webp', bytes: 9_000 },
    { w: 960, h: 640, key: 'media/products/abc-photo-960w.webp', bytes: 28_000 },
  ],
  created_at: new Date('2026-12-01T00:00:00Z'),
  updated_at: new Date('2026-12-01T00:00:00Z'),
};

const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const req = (url: string) => new Request(url);

beforeEach(() => {
  vi.mocked(getMedia).mockResolvedValue(ROW);
  vi.mocked(getObjectStream).mockImplementation(async (key: string) => ({
    key,
    contentType: 'image/webp',
    metadata: { namespace: 'media' },
    size: key.includes('480w') ? 9_000 : key.includes('960w') ? 28_000 : 100_000,
    stream: new ReadableStream<Uint8Array>({ start: (c) => c.close() }),
  }));
});

afterEach(() => {
  restoreEnv();
  vi.clearAllMocks();
});

describe('GP-04A FIX-02 rendition selection', () => {
  beforeEach(() => {
    vi.mocked(getCurrentAdmin).mockResolvedValue(null);
    vi.mocked(isMediaPublic).mockResolvedValue(true);
  });

  it('serves the full-size object when no width is asked for', async () => {
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.status).toBe(200);
    expect(getObjectStream).toHaveBeenCalledWith('media/products/abc-photo.webp');
    expect(res.headers.get('Content-Type')).toBe('image/webp');
  });

  it('serves a listed rendition when its exact width is asked for', async () => {
    const res = await GET(req('http://localhost/api/media/7?w=480'), params(7));
    expect(res.status).toBe(200);
    expect(getObjectStream).toHaveBeenCalledWith('media/products/abc-photo-480w.webp');
    expect(res.headers.get('Content-Length')).toBe('9000');
  });

  it('falls back to the full-size object for a width this row does not have', async () => {
    const res = await GET(req('http://localhost/api/media/7?w=1440'), params(7));
    expect(res.status).toBe(200);
    expect(getObjectStream).toHaveBeenCalledWith('media/products/abc-photo.webp');
  });

  it('never builds a key from the query, so a crafted width cannot reach another object', async () => {
    for (const w of [
      '../../inquiries/secret',
      '480w.webp',
      '0',
      '-480',
      '1e3',
      'media/products/other',
      '480; DROP TABLE media_assets',
    ]) {
      vi.mocked(getObjectStream).mockClear();
      const res = await GET(req(`http://localhost/api/media/7?w=${encodeURIComponent(w)}`), params(7));
      expect(res.status).toBe(200);
      // Whatever was asked for, only a key this row actually lists was fetched.
      const key = vi.mocked(getObjectStream).mock.calls[0]?.[0];
      expect([ROW.storage_key, ...ROW.derivatives.map((d) => d.key)]).toContain(key);
    }
  });

  it('gives each rendition its own ETag, so a cache cannot cross widths', async () => {
    const full = await GET(req('http://localhost/api/media/7'), params(7));
    const narrow = await GET(req('http://localhost/api/media/7?w=480'), params(7));
    const mid = await GET(req('http://localhost/api/media/7?w=960'), params(7));
    const tags = [full, narrow, mid].map((r) => r.headers.get('ETag'));
    expect(new Set(tags).size).toBe(3);
    expect(tags[1]).toContain('-480w');
  });
});

describe('GP-04A FIX-02 a rendition is exactly as private as its asset', () => {
  it('refuses every width of an unpublished asset to the public', async () => {
    vi.mocked(getCurrentAdmin).mockResolvedValue(null);
    vi.mocked(isMediaPublic).mockResolvedValue(false);

    for (const query of ['', '?w=480', '?w=960', '?w=1440']) {
      const res = await GET(req(`http://localhost/api/media/7${query}`), params(7));
      // 404, not 403: a private asset must not confirm that it exists.
      expect(res.status, `width "${query}" must not be served`).toBe(404);
    }
    expect(getObjectStream).not.toHaveBeenCalled();
  });

  it('serves an unpublished asset to a signed-in administrator, uncacheably', async () => {
    vi.mocked(getCurrentAdmin).mockResolvedValue({ id: 1, email: 'a@b.test' } as never);
    vi.mocked(isMediaPublic).mockResolvedValue(false);

    const res = await GET(req('http://localhost/api/media/7?w=480'), params(7));
    expect(res.status).toBe(200);
    // A cache must not outlive the permission that allowed the fetch.
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('allows a published asset to be cached publicly', async () => {
    vi.mocked(getCurrentAdmin).mockResolvedValue(null);
    vi.mocked(isMediaPublic).mockResolvedValue(true);
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.headers.get('Cache-Control')).toMatch(/^public, max-age=300/);
  });
});

describe('GP-04A FIX-02 delivery hardening', () => {
  beforeEach(() => {
    vi.mocked(getCurrentAdmin).mockResolvedValue(null);
    vi.mocked(isMediaPublic).mockResolvedValue(true);
  });

  it('sets nosniff and serves an image inline', async () => {
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Disposition')).toMatch(/^inline;/);
  });

  it('forces a PDF to download rather than render in the page', async () => {
    vi.mocked(getMedia).mockResolvedValue({
      ...ROW,
      kind: 'document',
      mime_type: 'application/pdf',
      original_name: 'terms.pdf',
      storage_key: 'media/documents/abc-terms.pdf',
      derivatives: [],
    });
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment;/);
  });

  it('rejects a non-numeric or negative id without touching storage', async () => {
    for (const id of ['abc', '-1', '0', '1.5', '../7']) {
      const res = await GET(req(`http://localhost/api/media/${id}`), params(id));
      expect(res.status).toBe(404);
    }
    expect(getObjectStream).not.toHaveBeenCalled();
  });

  it('404s an external video reference, which has no bytes to serve', async () => {
    vi.mocked(getMedia).mockResolvedValue({
      ...ROW,
      kind: 'video',
      storage_key: null,
      external_url: 'https://www.youtube.com/watch?v=abc',
      derivatives: [],
    });
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.status).toBe(404);
  });

  it('strips non-ASCII from the filename it echoes back', async () => {
    vi.mocked(getMedia).mockResolvedValue({ ...ROW, original_name: 'ছবি"\\x.webp' });
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    const disposition = res.headers.get('Content-Disposition') ?? '';
    expect(disposition).not.toContain('"ছবি');
    expect(disposition).toMatch(/^inline; filename="[\x20-\x21\x23-\x5B\x5D-\x7E]*"$/);
  });

  it('answers a storage failure as a server-side problem, not a missing file', async () => {
    vi.mocked(getObjectStream).mockRejectedValue(new Error('bucket unreachable'));
    const res = await GET(req('http://localhost/api/media/7'), params(7));
    expect(res.status).toBe(502);
  });
});
