import sharp from 'sharp';
import type { Metadata } from 'sharp';

/**
 * GP-04A FIX-02 — the one place a website image is processed.
 *
 * Both entry points into the Media Library (upload and replace) come through here, so
 * there is no second path by which an unprocessed file could be stored. What arrives is
 * whatever the owner picked off their disk; what leaves is a file that is safe to serve
 * and sized for the web.
 *
 * Why this exists at all, in order of how much it matters:
 *
 *  1. **Privacy.** A photo from a phone or a camera carries EXIF, and EXIF routinely
 *     carries GPS coordinates, the device serial, and the owner's name. Those were
 *     being stored verbatim and served to the public from a route designed to serve
 *     images inline. Re-encoding through libvips without `withMetadata()` drops every
 *     metadata block, which is the only reliable way to be sure nothing survives — a
 *     targeted "strip EXIF" pass leaves XMP, IPTC and maker notes behind.
 *
 *  2. **Decompression abuse.** The old check was `file.size`, which says nothing about
 *     how much memory an image needs once decoded. A 2 MB PNG can declare 40000×40000
 *     pixels and demand 6 GB to decode. Dimensions are now read from the header and
 *     refused before anything is decoded, and libvips is additionally capped with
 *     `limitInputPixels` so a lying header cannot get past the check either.
 *
 *  3. **Validation.** Magic bytes prove the first eight bytes of a file, not that the
 *     rest of it is an image. A full decode is the only thing that does, and it happens
 *     here, so a truncated or corrupt file is refused at upload rather than discovered
 *     by a visitor.
 *
 *  4. **Weight.** An owner uploads what their camera or their screenshot tool produced.
 *     Serving a 4000 px, 8 MB PNG as a card thumbnail is the single most expensive
 *     thing a content site does to a phone on mobile data.
 *
 * What it deliberately does not do:
 *
 *  - It never flattens animation. An animated GIF or WebP is processed with every frame
 *     intact and stays animated; a still image is not animated to match.
 *  - It never flattens transparency onto a background colour. Alpha is carried into
 *     WebP, which supports it, so a logo stays cut out rather than gaining a white box.
 *  - It never enlarges. An image smaller than the target keeps its own dimensions, so a
 *     small logo is not blurred up to a size it never had.
 *  - It does not touch PDFs or external video references. Those are not images, and
 *     inquiry attachments never reach this module at all — they are confidential and
 *     travel a separate path that this file is not imported into.
 *
 * Dependency note (corrected in GP-04A-R). `sharp` was originally left undeclared on
 * the grounds that `next@16.4.6` already carries it. That was wrong in a way that only
 * shows up on the server: Next lists it under `optionalDependencies`, so an install run
 * with `--omit=optional`, or a Next upgrade that drops it, would leave this import
 * unresolvable at runtime with nothing in `package.json` to explain why. It is now an
 * explicit, exactly-pinned production dependency (`sharp: 0.35.5`, the version Next
 * resolved anyway, so the install tree is unchanged). The prebuilt
 * `@img/sharp-linux-x64` and `@img/sharp-libvips-linux-x64` binaries are recorded in
 * the lockfile, so a clean Linux x64 / Node 22 production install needs no compiler and
 * no system libvips.
 */

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

function envInt(name: string, fallback: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.min(Math.trunc(raw), max);
}

/** Largest edge an image is stored at. Beyond this it is scaled down, never cropped. */
export function maxImageDimension(): number {
  return envInt('MAX_IMAGE_DIMENSION', 2400, 8000);
}

/**
 * Total pixels an image may declare. Checked against the header before a decode, which
 * is what stops a decompression bomb costing anything.
 */
export function maxImagePixels(): number {
  return envInt('MAX_IMAGE_MEGAPIXELS', 40, 200) * 1_000_000;
}

/** Widths offered to `srcset`, narrowest first. Only ones below the stored width are made. */
export function derivativeWidths(): number[] {
  const raw = process.env.IMAGE_DERIVATIVE_WIDTHS;
  const parsed = (raw ? raw.split(',') : ['480', '960', '1440'])
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isInteger(n) && n >= 64 && n <= 4000);
  return [...new Set(parsed)].sort((a, b) => a - b).slice(0, 6);
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export type ImageDerivative = {
  /** Intrinsic width of this rendition. */
  width: number;
  height: number;
  buffer: Buffer;
  bytes: number;
};

export type ProcessedImage = {
  buffer: Buffer;
  mime: string;
  extension: string;
  width: number;
  height: number;
  animated: boolean;
  hasAlpha: boolean;
  /** Smaller renditions for `srcset`, narrowest first. Empty for animated images. */
  derivatives: ImageDerivative[];
  /** What the source declared, for the admin to report what changed. */
  source: { mime: string; width: number; height: number; bytes: number };
};

export type ImageRejection = { ok: false; error: string };
export type ImageResult = { ok: true; image: ProcessedImage } | ImageRejection;

const ANIMATED_INPUT = new Set(['image/gif', 'image/webp']);

/**
 * Quality is chosen by what the image is, not by one global number.
 *
 * A photograph tolerates chroma loss that makes a screenshot's text look smeared, and
 * screenshots, UI captures and logos are most of what this library holds. So anything
 * that arrived as PNG — which is what every screenshot tool and every logo export
 * produces — is encoded at a markedly higher quality than a JPEG photograph, and alpha
 * is always encoded losslessly so a cut-out edge stays clean.
 */
function encodeOptions(sourceMime: string, hasAlpha: boolean) {
  const crisp = sourceMime === 'image/png';
  return {
    quality: crisp ? 92 : 82,
    alphaQuality: 100,
    effort: 4,
    smartSubsample: !crisp,
    // Losslessly re-encoding an already-lossy JPEG would only preserve its artefacts at
    // a much larger size, so lossless is reserved for the crisp-source case where it
    // genuinely matters and only when there is alpha to protect.
    lossless: false,
    force: true,
    ...(hasAlpha && crisp ? { nearLossless: true } : {}),
  };
}

/**
 * Decodes, validates, normalises and re-encodes one website image.
 *
 * `buffer` must already have passed the magic-byte allow-list in `media.ts`: this
 * function trusts that SVG and every non-image container were refused before it, and
 * never asks libvips to guess a format.
 */
export async function processWebsiteImage(buffer: Buffer, sourceMime: string): Promise<ImageResult> {
  const pixelCap = maxImagePixels();

  let probe: Metadata;
  try {
    // GP-04A-R: the header probe is deliberately NOT capped.
    //
    // It used to pass `limitInputPixels: pixelCap` here as "belt and braces". That
    // made the explicit, informative check below unreachable: libvips throws on an
    // oversized input at `metadata()` time, so an owner who exported a 12000 px photo
    // was told their file "may be corrupt or only partly uploaded" — which is wrong,
    // and sends them off to re-export a file that was never damaged. The same throw
    // also swallowed the per-frame accounting for animations.
    //
    // Reading a header is not a decode: it costs a few hundred bytes and no pixel
    // buffer, so there is nothing to protect against at this step. Every pass that
    // actually decodes still carries `limitInputPixels`, so a header that understates
    // its own size is still stopped before it can allocate anything.
    probe = await sharp(buffer, { animated: false }).metadata();
  } catch {
    return { ok: false, error: 'That image could not be read. It may be corrupt or only partly uploaded.' };
  }

  const srcWidth = probe.width ?? 0;
  const srcHeight = probe.height ?? 0;
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { ok: false, error: 'That image reports no dimensions, so it cannot be processed.' };
  }

  const frames = probe.pages && probe.pages > 0 ? probe.pages : 1;
  if (srcWidth * srcHeight * frames > pixelCap) {
    const mp = Math.round(pixelCap / 1_000_000);
    return {
      ok: false,
      error: `That image is ${srcWidth}×${srcHeight}${frames > 1 ? ` across ${frames} frames` : ''}, which is more than the ${mp} megapixel limit. Export it smaller and try again.`,
    };
  }

  const animated = frames > 1 && ANIMATED_INPUT.has(sourceMime);
  const limit = maxImageDimension();

  try {
    const pipeline = sharp(buffer, { limitInputPixels: pixelCap, animated })
      // No arguments: apply whatever the EXIF orientation tag says, then discard the
      // tag. Without this, a portrait phone photo is stored on its side, because the
      // pixels are landscape and only the tag said otherwise.
      .rotate()
      .resize({
        width: limit,
        height: animated ? undefined : limit,
        fit: 'inside',
        // Never upscale: a 300 px logo stays 300 px rather than being blurred to 2400.
        withoutEnlargement: true,
      });

    // No `withMetadata()` anywhere in this chain, which is what drops EXIF, GPS, XMP,
    // IPTC and maker notes. The one thing worth keeping would be the colour profile,
    // and libvips has already converted the pixels to sRGB by this point, so keeping it
    // would describe the wrong thing.
    const out = pipeline.webp({ ...encodeOptions(sourceMime, Boolean(probe.hasAlpha)), ...(animated ? { loop: probe.loop ?? 0 } : {}) });

    const { data, info } = await out.toBuffer({ resolveWithObject: true });

    // For an animated image `info.height` is the height of the whole filmstrip, so the
    // frame height has to be derived or the stored dimensions would be frames× too tall.
    const storedHeight = animated && frames > 0 ? Math.round(info.height / frames) : info.height;

    const processed: ProcessedImage = {
      buffer: data,
      mime: 'image/webp',
      extension: 'webp',
      width: info.width,
      height: storedHeight,
      animated,
      hasAlpha: Boolean(probe.hasAlpha),
      derivatives: [],
      source: { mime: sourceMime, width: srcWidth, height: srcHeight, bytes: buffer.byteLength },
    };

    // Derivatives: still images only. Re-encoding every frame of an animation at three
    // more widths costs far more than it saves, and an animation is never the thing a
    // phone most needs shrunk.
    if (!animated) {
      for (const width of derivativeWidths()) {
        if (width >= processed.width) continue;
        const derived = await sharp(buffer, { limitInputPixels: pixelCap })
          .rotate()
          .resize({ width, fit: 'inside', withoutEnlargement: true })
          .webp(encodeOptions(sourceMime, Boolean(probe.hasAlpha)))
          .toBuffer({ resolveWithObject: true });
        processed.derivatives.push({
          width: derived.info.width,
          height: derived.info.height,
          buffer: derived.data,
          bytes: derived.data.byteLength,
        });
      }
    }

    return { ok: true, image: processed };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/limitInputPixels|too large/i.test(message)) {
      return { ok: false, error: 'That image is too large to process. Export it smaller and try again.' };
    }
    return { ok: false, error: 'That image could not be processed. Re-export it and try again.' };
  }
}

/**
 * Proves an output carries no EXIF, GPS or other metadata block.
 *
 * Used by the test suite rather than by the request path: the guarantee comes from not
 * calling `withMetadata()`, and this is how that guarantee is checked rather than
 * asserted.
 */
export async function metadataBlocksIn(buffer: Buffer): Promise<string[]> {
  const meta = await sharp(buffer, { animated: false }).metadata();
  const present: string[] = [];
  if (meta.exif) present.push('exif');
  if (meta.icc) present.push('icc');
  if (meta.iptc) present.push('iptc');
  if (meta.xmp) present.push('xmp');
  return present;
}
