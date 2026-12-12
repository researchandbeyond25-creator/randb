/**
 * GP-03 — status chips.
 *
 * One chip component with a named tone, so a new status anywhere in the panel picks a
 * tone rather than inventing a colour pair. The pairs live in globals.css under
 * `.ad-pill[data-tone]` with a dark-theme override for each, and every pair was checked
 * against its own background for WCAG AA normal text in both themes.
 */

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span data-tone={tone} className="ad-pill">
      {children}
    </span>
  );
}

const INQUIRY_TONE: Record<string, Tone> = {
  pending: 'warning',
  in_review: 'info',
  completed: 'success',
};
const INQUIRY_LABEL: Record<string, string> = {
  pending: 'Pending',
  in_review: 'In review',
  completed: 'Completed',
};

export function StatusPill({ status }: { status: string }) {
  return <Pill tone={INQUIRY_TONE[status] ?? 'neutral'}>{INQUIRY_LABEL[status] ?? status}</Pill>;
}

/** Whether a content record is shown on the public website. */
export function VisibilityPill({ active }: { active: boolean }) {
  return <Pill tone={active ? 'success' : 'neutral'}>{active ? 'Visible' : 'Hidden'}</Pill>;
}

/** Draft / published, for the record types the GP-02B contracts define. */
export function PublishPill({ status }: { status: 'draft' | 'published' | string }) {
  return <Pill tone={status === 'published' ? 'success' : 'neutral'}>{status === 'published' ? 'Published' : 'Draft'}</Pill>;
}
