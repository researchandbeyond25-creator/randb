'use client';

import { useCallback, useId, useState } from 'react';
import { IconImage } from '../icons';
import { InlineMessage } from './feedback';

/**
 * GP-03 — the image interface.
 *
 * This is the *interface* a media library will plug into, not a library. There is no
 * upload control here on purpose: the only upload path in this codebase is the private
 * inquiry attachment, which is admin-download-only and must stay that way, and the
 * brief rules out enabling public file uploads. Adding an upload button would have
 * meant building public file serving to go with it.
 *
 * What it does today is accept an image that already exists — a path under /images in
 * the repository, or an https URL — validate it, and preview it with its alternative
 * text. `onBrowse` is the seam: give it a handler and the Browse button appears, so a
 * future library opens from here without this component changing.
 */

export type MediaValue = { src: string; alt: string };

export function validateMediaSrc(raw: string): { ok: true } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: true }; // empty means "no image", which is allowed

  if (text.startsWith('/')) {
    if (text.startsWith('//')) return { ok: false, error: 'Start the path with a single / or use https://' };
    if (!/^\/[\w\-./]+\.(png|jpe?g|webp|avif|svg)$/i.test(text)) {
      return { ok: false, error: 'Use a path to an image file in the site, for example /images/team/ayesha.webp' };
    }
    return { ok: true };
  }

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'Enter an image path starting with / or a full https:// address.' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, error: 'An image address must use https://' };
  }
  return { ok: true };
}

export default function MediaPicker({
  name,
  value,
  label = 'Image',
  hint,
  onBrowse,
}: {
  /** Posts `${name}_src` and `${name}_alt`. */
  name: string;
  value?: MediaValue;
  label?: string;
  hint?: string;
  /** Supply when a media library exists; until then the Browse button is not shown. */
  onBrowse?: () => void;
}) {
  const [src, setSrc] = useState(value?.src ?? '');
  const [alt, setAlt] = useState(value?.alt ?? '');
  const [broken, setBroken] = useState(false);
  const baseId = useId();

  const check = validateMediaSrc(src);
  const onSrcChange = useCallback((next: string) => {
    setSrc(next);
    setBroken(false);
  }, []);

  const showPreview = check.ok && src.trim().length > 0 && !broken;
  const needsAlt = src.trim().length > 0 && alt.trim().length === 0;

  return (
    <fieldset className="ad-card p-4">
      <legend className="ad-label px-1">{label}</legend>
      {hint ? <p className="text-muted mb-3 text-[0.84rem]">{hint}</p> : null}

      <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <div
          className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg"
          style={{ background: 'var(--rb-ad-head)', border: '1px solid var(--rb-ad-line)' }}
        >
          {showPreview ? (
            // A plain img: the source may be an arbitrary https host, which the Next
            // image optimiser would have to be configured to allow host by host.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt || ''}
              className="h-full w-full object-cover"
              onError={() => setBroken(true)}
            />
          ) : (
            <span className="text-subtle flex flex-col items-center gap-1 text-[0.75rem]">
              <IconImage size={20} />
              {broken ? 'Not found' : 'No image'}
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <div>
            <label htmlFor={`${baseId}-src`} className="text-subtle mb-1 block text-[0.78rem] font-semibold">
              Image path or address
            </label>
            <div className="flex gap-2">
              <input
                id={`${baseId}-src`}
                name={`${name}_src`}
                className="ad-input"
                placeholder="/images/team/example.webp"
                value={src}
                aria-invalid={!check.ok || undefined}
                aria-describedby={`${baseId}-src-help`}
                onChange={(e) => onSrcChange(e.target.value)}
              />
              {onBrowse ? (
                <button type="button" className="ad-btn ad-btn-ghost" onClick={onBrowse}>
                  Browse
                </button>
              ) : null}
            </div>
            <p id={`${baseId}-src-help`} className="text-muted mt-1 text-[0.8rem]">
              An image already in the site (a path starting with /) or an https address.
            </p>
          </div>

          <div>
            <label htmlFor={`${baseId}-alt`} className="text-subtle mb-1 block text-[0.78rem] font-semibold">
              Describe the image for screen readers
            </label>
            <input
              id={`${baseId}-alt`}
              name={`${name}_alt`}
              className="ad-input"
              placeholder="Two researchers reviewing a dataset"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
            />
          </div>

          {!check.ok ? <InlineMessage tone="danger">{check.error}</InlineMessage> : null}
          {broken && check.ok ? (
            <InlineMessage tone="warning">
              That image could not be loaded. Check the path or address.
            </InlineMessage>
          ) : null}
          {needsAlt && check.ok ? (
            <InlineMessage tone="warning">
              Add a description. Without it the image is invisible to anyone using a screen reader.
            </InlineMessage>
          ) : null}
          {!onBrowse ? (
            <p className="text-subtle text-[0.8rem]">
              There is no media library yet, so images are referenced rather than uploaded here.
            </p>
          ) : null}
        </div>
      </div>
    </fieldset>
  );
}
