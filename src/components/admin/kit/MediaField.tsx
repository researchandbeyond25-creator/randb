'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { IconImage, IconSearch, IconTrash } from '../icons';
import { Dialog } from './Dialog';
import { InlineMessage } from './feedback';

/**
 * GP-04 — choosing an asset from the central Media Library.
 *
 * This replaces typing a path. A content record stores a media *id*, so the public
 * site resolves the file, its ALT text and its caption from one record; correcting an
 * ALT text in the library corrects it everywhere the asset is used, rather than in
 * however many forms happened to repeat it.
 *
 * Alternative text is edited in the library, not here, for the same reason — one
 * description per asset. The field shows whether the chosen asset has one, because a
 * missing ALT text is an accessibility defect the owner should see at the point of use.
 */

export type MediaSummary = {
  id: number;
  kind: 'image' | 'document' | 'video';
  title: string;
  originalName: string;
  folder: string;
  altBn: string;
  altEn: string;
  width: number | null;
  height: number | null;
  usageCount: number;
  url: string | null;
  thumb: string | null;
};

function Thumb({ item, size = 72 }: { item: MediaSummary; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-md"
      style={{
        width: size,
        height: size,
        background: 'var(--rb-ad-head)',
        border: '1px solid var(--rb-ad-line)',
      }}
    >
      {item.thumb ? (
        // A plain img: these are served by /api/media/[id], which is not a configured
        // Next image loader host and is access-checked per request.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumb} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="text-subtle text-[0.7rem] uppercase">{item.kind === 'video' ? 'video' : 'PDF'}</span>
      )}
    </span>
  );
}

function Browser({
  open,
  onClose,
  accept,
  onPick,
  multiple,
}: {
  open: boolean;
  onClose: () => void;
  accept?: 'image' | 'document' | 'video';
  onPick: (item: MediaSummary) => void;
  multiple: boolean;
}) {
  const [items, setItems] = useState<MediaSummary[]>([]);
  const [search, setSearch] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (accept) params.set('kind', accept);
    if (search.trim()) params.set('q', search.trim());
    // The loading state is set when the request actually starts, not when the effect
    // runs: typing in the search box reschedules the timer, and a spinner that appeared
    // on every keystroke would flicker without telling the user anything.
    const timer = setTimeout(() => {
      setState('loading');
      fetch(`/api/admin/media?${params.toString()}`, { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load failed'))))
        .then((data: { items: MediaSummary[] }) => {
          if (cancelled) return;
          setItems(data.items);
          setState('idle');
        })
        .catch(() => {
          if (!cancelled) setState('error');
        });
    }, search ? 220 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, accept, search]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Media library"
      description={multiple ? 'Choose one or more. Click an item to add it.' : 'Choose one item.'}
      width="lg"
      footer={
        <>
          <a href="/admin/media" className="ad-btn ad-btn-ghost" target="_blank" rel="noreferrer">
            Open the library
          </a>
          <button type="button" className="ad-btn ad-btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <label className="relative mb-3 block">
        <span className="sr-only">Search the media library</span>
        <span className="text-subtle pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
          <IconSearch size={15} />
        </span>
        <input
          className="ad-input pl-9"
          placeholder="Search by name or description"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>

      {state === 'error' ? (
        <InlineMessage tone="danger">The library could not be loaded. Reload the page and try again.</InlineMessage>
      ) : null}

      {state === 'loading' && !items.length ? <p className="text-muted text-[0.86rem]">Loading…</p> : null}

      {state !== 'error' && !items.length && state !== 'loading' ? (
        <div className="py-6 text-center">
          <p className="text-muted text-[0.88rem]">Nothing here yet.</p>
          <a href="/admin/media" className="ad-btn ad-btn-ghost mt-3" target="_blank" rel="noreferrer">
            Upload a file
          </a>
        </div>
      ) : null}

      <ul className="grid max-h-[22rem] gap-2 overflow-y-auto sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onPick(item)}
              className="ad-card flex w-full items-center gap-3 p-2 text-left"
            >
              <Thumb item={item} size={56} />
              <span className="min-w-0 flex-1">
                <span className="text-heading block truncate text-[0.86rem] font-semibold">
                  {item.title || item.originalName}
                </span>
                <span className="text-subtle block truncate text-[0.78rem]">
                  {item.folder}
                  {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                  {!item.altEn && !item.altBn && item.kind === 'image' ? ' · no description' : ''}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export function MediaField({
  name,
  label,
  hint,
  accept = 'image',
  initial,
  required,
}: {
  /** Posts a single id. */
  name: string;
  label: string;
  hint?: string;
  accept?: 'image' | 'document' | 'video';
  initial?: MediaSummary | null;
  required?: boolean;
}) {
  const [picked, setPicked] = useState<MediaSummary | null>(initial ?? null);
  const [open, setOpen] = useState(false);
  const describedBy = useId();

  const pick = useCallback((item: MediaSummary) => {
    setPicked(item);
    setOpen(false);
  }, []);

  const missingAlt = picked?.kind === 'image' && !picked.altEn.trim() && !picked.altBn.trim();

  return (
    <fieldset className="ad-card p-4">
      <legend className="ad-label px-1">
        {label}
        {required ? (
          <span aria-hidden="true" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
            {' '}
            *
          </span>
        ) : null}
      </legend>
      {hint ? (
        <p id={describedBy} className="text-muted mb-3 text-[0.84rem]">
          {hint}
        </p>
      ) : null}

      <input type="hidden" name={name} value={picked ? String(picked.id) : ''} />

      <div className="flex flex-wrap items-center gap-3">
        {picked ? (
          <>
            <Thumb item={picked} />
            <span className="min-w-0 flex-1">
              <span className="text-heading block truncate text-[0.88rem] font-semibold">
                {picked.title || picked.originalName}
              </span>
              <a
                href={`/admin/media/${picked.id}`}
                className="text-[0.8rem] underline"
                target="_blank"
                rel="noreferrer"
              >
                Edit its description in the library
              </a>
            </span>
          </>
        ) : (
          <span className="text-subtle flex items-center gap-2 text-[0.86rem]">
            <IconImage size={18} />
            Nothing chosen
          </span>
        )}

        <span className="flex gap-2">
          <button type="button" className="ad-btn ad-btn-ghost" onClick={() => setOpen(true)}>
            {picked ? 'Change' : 'Choose'}
          </button>
          {picked ? (
            <button type="button" className="ad-btn ad-btn-ghost" onClick={() => setPicked(null)}>
              Remove
            </button>
          ) : null}
        </span>
      </div>

      {missingAlt ? (
        <div className="mt-3">
          <InlineMessage tone="warning">
            This image has no description, so it is invisible to anyone using a screen reader. Add one in the
            library.
          </InlineMessage>
        </div>
      ) : null}

      <Browser open={open} onClose={() => setOpen(false)} accept={accept} onPick={pick} multiple={false} />
    </fieldset>
  );
}

export function MediaListField({
  name,
  label,
  hint,
  accept = 'image',
  initial,
  max = 12,
}: {
  /** Posts newline-separated ids in the chosen order. */
  name: string;
  label: string;
  hint?: string;
  accept?: 'image' | 'document' | 'video';
  initial?: MediaSummary[];
  max?: number;
}) {
  const [items, setItems] = useState<MediaSummary[]>(initial ?? []);
  const [open, setOpen] = useState(false);

  const add = useCallback(
    (item: MediaSummary) => {
      setItems((current) =>
        current.some((i) => i.id === item.id) || current.length >= max ? current : [...current, item],
      );
    },
    [max],
  );

  const move = (index: number, delta: number) =>
    setItems((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  return (
    <fieldset className="ad-card p-4">
      <legend className="ad-label px-1">{label}</legend>
      {hint ? <p className="text-muted mb-3 text-[0.84rem]">{hint}</p> : null}

      <input type="hidden" name={name} value={items.map((i) => i.id).join('\n')} />

      {items.length ? (
        <ul className="mb-3 space-y-2">
          {items.map((item, index) => (
            <li key={item.id} className="flex items-center gap-3">
              <span className="text-subtle w-5 shrink-0 text-[0.8rem] tabular-nums">{index + 1}</span>
              <Thumb item={item} size={48} />
              <span className="text-ink min-w-0 flex-1 truncate text-[0.86rem]">
                {item.title || item.originalName}
              </span>
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  className="ad-btn ad-btn-ghost ad-btn-sm"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${item.title || item.originalName} earlier`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="ad-btn ad-btn-ghost ad-btn-sm"
                  onClick={() => move(index, 1)}
                  disabled={index === items.length - 1}
                  aria-label={`Move ${item.title || item.originalName} later`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="ad-btn ad-btn-ghost ad-btn-sm"
                  onClick={() => setItems((c) => c.filter((i) => i.id !== item.id))}
                  aria-label={`Remove ${item.title || item.originalName}`}
                >
                  <IconTrash size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-subtle mb-3 text-[0.86rem]">Nothing chosen.</p>
      )}

      <button
        type="button"
        className="ad-btn ad-btn-ghost"
        onClick={() => setOpen(true)}
        disabled={items.length >= max}
      >
        Add from the library
      </button>
      {items.length >= max ? (
        <span className="text-subtle ml-2 text-[0.8rem]">Maximum of {max} reached.</span>
      ) : null}

      <Browser open={open} onClose={() => setOpen(false)} accept={accept} onPick={add} multiple />
    </fieldset>
  );
}
