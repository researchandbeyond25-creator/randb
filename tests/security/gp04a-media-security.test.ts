import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { restoreEnv, setEnv } from '../setup/env';
import {
  ACCEPTED_MIME,
  checkMediaUpload,
  checkVideoUrl,
  maxMediaBytes,
  sniffType,
} from '@/lib/cms/media';
import { metadataBlocksIn, processWebsiteImage } from '@/lib/cms/image-pipeline';
import { isSafeObjectKey } from '@/lib/storage';

/**
 * GP-04A-R FIX-02 — the security properties of the Media Library, as properties.
 *
 * The database is mocked away: nothing in this file needs a row, and a test that
 * needed one would be testing Postgres. What it does exercise is every decision made
 * before a byte reaches storage — what is identified, what is refused, and what is
 * still present in the bytes that come out.
 */

vi.mock('@/lib/db', () => ({
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
  transaction: vi.fn(),
}));

afterEach(restoreEnv);

const file = (bytes: Buffer | string, name: string, type = '') =>
  new File([new Uint8Array(Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes))], name, { type });

async function realPng(width = 40, height = 40): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#336699' } }).png().toBuffer();
}

describe('GP-04A content sniffing decides what is stored, not the client', () => {
  it('identifies each accepted format from its leading bytes', async () => {
    const png = await realPng();
    expect(sniffType(png)).toEqual({ mime: 'image/png', kind: 'image' });
    expect(sniffType(await sharp(png).jpeg().toBuffer())).toEqual({ mime: 'image/jpeg', kind: 'image' });
    expect(sniffType(await sharp(png).webp().toBuffer())).toEqual({ mime: 'image/webp', kind: 'image' });
    expect(sniffType(await sharp(png).gif().toBuffer())).toEqual({ mime: 'image/gif', kind: 'image' });
    expect(sniffType(Buffer.from('%PDF-1.7\n...'))).toEqual({ mime: 'application/pdf', kind: 'document' });
  });

  it('refuses SVG however it is labelled, because it can carry script', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    expect(sniffType(Buffer.from(svg))).toBeNull();
    expect(ACCEPTED_MIME).not.toContain('image/svg+xml');

    const rejected = await checkMediaUpload(file(svg, 'logo.svg', 'image/svg+xml'));
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.error).toMatch(/SVG is refused/i);

    // Also refused when it lies about being a PNG in both name and declared type.
    const disguised = await checkMediaUpload(file(svg, 'logo.png', 'image/png'));
    expect(disguised.ok).toBe(false);
  });

  it('refuses HTML, scripts and executables', async () => {
    for (const [bytes, name, type] of [
      ['<!doctype html><script>x</script>', 'page.html', 'text/html'],
      ['#!/bin/sh\nrm -rf /', 'run.sh', 'application/x-sh'],
      ['MZ\u0090\u0000\u0003', 'app.exe', 'application/octet-stream'],
      ['PK\u0003\u0004', 'archive.zip', 'application/zip'],
    ] as const) {
      const result = await checkMediaUpload(file(bytes, name, type));
      expect(result.ok, `${name} must be refused`).toBe(false);
    }
  });

  it('refuses a file whose name disagrees with its content', async () => {
    const result = await checkMediaUpload(file(await realPng(), 'report.pdf', 'application/pdf'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/is a PNG but is named \.pdf/);
  });

  it('accepts .jpeg as a name for a JPEG, and trusts the bytes over the declared type', async () => {
    const jpeg = await sharp(await realPng()).jpeg().toBuffer();
    const named = await checkMediaUpload(file(jpeg, 'photo.jpeg', 'image/png'));
    expect(named.ok).toBe(true);
    if (named.ok) expect(named.mime).toBe('image/jpeg');
  });

  it('refuses an empty file and one over the size limit', async () => {
    expect((await checkMediaUpload(file('', 'empty.png'))).ok).toBe(false);
    setEnv('MAX_MEDIA_MB', '1');
    const oversized = await checkMediaUpload(file(Buffer.alloc(2 * 1024 * 1024, 1), 'big.png'));
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.error).toMatch(/larger than the 1 MB limit/);
  });

  it('caps the configurable size limit so it cannot be raised without bound', () => {
    setEnv('MAX_MEDIA_MB', '9999');
    expect(maxMediaBytes()).toBe(25 * 1024 * 1024);
    setEnv('MAX_MEDIA_MB', 'nonsense');
    expect(maxMediaBytes()).toBe(10 * 1024 * 1024);
  });
});

describe('GP-04A no unprocessed original with metadata is ever reachable', () => {
  it('leaves nothing identifying in the bytes that would be stored', async () => {
    const source = await sharp({ create: { width: 500, height: 320, channels: 3, background: '#aa5522' } })
      // IFD3 is libvips' GPS directory; a `GPS` key is accepted and then dropped, so
      // the fixture would carry no coordinates. See the note in the pipeline unit test.
      .withExif({
        IFD0: { Make: 'SECRETCAM', Model: 'XZ-9', Artist: 'Private Person' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 45/1 0/1', GPSLongitudeRef: 'E' },
      })
      .jpeg()
      .toBuffer();

    // The fixture carries an EXIF block before anything processes it.
    expect((await sharp(source).metadata()).exif).toBeDefined();

    const checked = await checkMediaUpload(file(source, 'holiday.jpg', 'image/jpeg'));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;

    const processed = await processWebsiteImage(checked.buffer, checked.mime);
    expect(processed.ok).toBe(true);
    if (!processed.ok) return;

    expect(await metadataBlocksIn(processed.image.buffer)).toEqual([]);
    for (const needle of ['SECRETCAM', 'XZ-9', 'Private Person', 'Exif', 'GPS']) {
      expect(processed.image.buffer.includes(Buffer.from(needle)), `${needle} must not survive`).toBe(false);
    }
    // The bytes that would be written are the processed ones, not the upload.
    expect(processed.image.buffer.equals(checked.buffer)).toBe(false);
  });

  it('refuses a decompression bomb before anything is decoded', async () => {
    // Declares far more pixels than the cap; a decode would want gigabytes.
    const bomb = await sharp({ create: { width: 6000, height: 6000, channels: 3, background: '#ffffff' } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    setEnv('MAX_IMAGE_MEGAPIXELS', '4');
    const result = await processWebsiteImage(bomb, 'image/png');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // And it says why, so the refusal is actionable rather than looking like a fault.
      expect(result.error).toMatch(/megapixel limit/);
      expect(result.error).toContain('6000');
    }
  });
});

describe('GP-04A rendition keys stay inside the namespace they belong to', () => {
  /**
   * The rendition key is derived in `media.ts` as `<primary stem>-<width>w.webp`. This
   * reproduces that derivation and checks the result for every width the pipeline can
   * emit, because a key that escaped `media/` is how one namespace reaches another.
   */
  const renditionKey = (primary: string, width: number) =>
    `${primary.replace(/\.[A-Za-z0-9]+$/, '')}-${width}w.webp`;

  it('keeps a rendition a sibling of its primary, under media/', () => {
    for (const width of [480, 960, 1440]) {
      const key = renditionKey('media/products/abc123-photo.webp', width);
      expect(key.startsWith('media/products/')).toBe(true);
      expect(isSafeObjectKey(key)).toBe(true);
      expect(key).not.toContain('..');
    }
  });

  it('refuses keys that would traverse out of the media namespace', () => {
    for (const bad of [
      '../inquiries/secret.pdf',
      'media/../inquiries/secret.pdf',
      '/etc/passwd',
      'media/products/../../inquiries/x.pdf',
    ]) {
      expect(isSafeObjectKey(bad), `${bad} must be unsafe`).toBe(false);
    }
  });
});

describe('GP-04A external video references cannot become a fetch primitive', () => {
  it('accepts only https on the approved players', () => {
    expect(checkVideoUrl('https://www.youtube.com/watch?v=abc').ok).toBe(true);
    expect(checkVideoUrl('https://player.vimeo.com/video/1').ok).toBe(true);
    expect(checkVideoUrl('https://youtu.be/abc').ok).toBe(true);
  });

  it('refuses other hosts, other schemes and internal addresses', () => {
    for (const bad of [
      'http://www.youtube.com/watch?v=abc',
      'https://evil.example/video.mp4',
      'https://127.0.0.1:8080/admin',
      'https://169.254.169.254/latest/meta-data/',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'not a url',
    ]) {
      expect(checkVideoUrl(bad).ok, `${bad} must be refused`).toBe(false);
    }
  });
});
