'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { IconClose } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import type { AnnouncementContent } from '@/lib/content/types';
import { CtaLink } from './primitives';

/**
 * GP-02B — the announcement bar.
 *
 * The scheduling window is resolved server-side by `resolveAnnouncement`, so by the
 * time an announcement reaches this component it is already due. That keeps the
 * component pure: it reads no clock and renders the same output for the same props.
 *
 * Dismissal is remembered per announcement id in sessionStorage, so closing one does
 * not suppress a later, different announcement. It is read through
 * `useSyncExternalStore` rather than an effect, which gives the server render a
 * defined value ("not dismissed") and avoids a hydration mismatch.
 */

const KEY = (id: string) => `rb-ann-${id}`;

/** sessionStorage only changes here, so subscribers are notified by a manual bump. */
const listeners = new Set<() => void>();
function emit() {
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export default function AnnouncementBar({
  lang,
  announcement,
}: {
  lang: Lang;
  announcement: AnnouncementContent | null;
}) {
  const t = getDict(lang).business.announcement;
  const id = announcement?.id ?? '';

  const getSnapshot = useCallback(() => {
    if (!id) return false;
    try {
      return window.sessionStorage.getItem(KEY(id)) === '1';
    } catch {
      // Private browsing or storage disabled: keep showing the bar.
      return false;
    }
  }, [id]);

  // On the server nothing is dismissed, which is also the correct first client render.
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, () => false);

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(KEY(id), '1');
    } catch {
      // Nothing to persist; the bar simply reappears on the next visit.
    }
    emit();
  }, [id]);

  if (!announcement?.message || dismissed) return null;

  return (
    <div className="dark-band relative z-[55] text-step-sm">
      <div className="shell flex min-h-11 flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2.5 text-center">
        <p className="band-text font-medium">{announcement.message}</p>
        <CtaLink cta={announcement.cta ? { ...announcement.cta, variant: 'link' } : null} />
        {announcement.dismissible ? (
          <button
            type="button"
            onClick={dismiss}
            aria-label={t.dismiss}
            className="band-muted hover:band-text absolute right-3 flex h-8 w-8 items-center justify-center rounded-full"
          >
            <IconClose size={15} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
