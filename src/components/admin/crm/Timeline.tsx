import { ACTIVITY_META, describeActivity, type Activity } from '@/lib/crm/activity';
import { formatDateTime } from '@/lib/format';
import { EmptyState } from '@/components/admin/kit/feedback';
import { IconCheck, IconClock, IconFile, IconMail, IconPhone, IconPin, IconQuote, IconStar, IconTeam } from '@/components/icons';

/**
 * GP-05 — the lead activity timeline.
 *
 * The one thing this component exists to make visible is the difference between an event
 * the server observed and one an administrator asserted. "Stage changed to Qualified" is
 * something the application did and can vouch for. "Phoned them, no answer" is somebody's
 * account of what happened off-system, and it is marked **Recorded by hand** so nobody
 * reading the history months later mistakes it for a delivery receipt.
 *
 * Nothing here can edit or delete an entry. The timeline is append-only by design, which
 * is the only way it stays worth consulting.
 */

const ICONS = {
  inbox: IconFile,
  user: IconTeam,
  flag: IconPin,
  check: IconCheck,
  note: IconQuote,
  clock: IconClock,
  phone: IconPhone,
  mail: IconMail,
  star: IconStar,
} as const;

export default function Timeline({ items }: { items: Activity[] }) {
  if (items.length === 0) {
    return <EmptyState title="Nothing recorded yet" hint="Stage changes, notes and follow-ups appear here as they happen." />;
  }

  return (
    <ol className="px-5 py-4">
      {items.map((item, index) => {
        const meta = ACTIVITY_META[item.type] ?? { label: item.type, icon: 'note' as const, manual: true };
        const Icon = ICONS[meta.icon] ?? IconQuote;
        const summary = describeActivity(item);
        const byHand = !item.is_system;
        return (
          <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
            {/* The connecting line, drawn behind every entry but the last. */}
            {index < items.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-7 bottom-0 left-[0.6875rem] w-px"
                style={{ background: 'var(--rb-ad-line)' }}
              />
            ) : null}
            <span
              aria-hidden="true"
              className="relative mt-0.5 flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full"
              style={{ background: 'var(--rb-ad-head)', color: 'var(--rb-ad-muted)' }}
            >
              <Icon size={12} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-[0.9rem]">
                <span className="text-heading font-semibold">{meta.label}</span>
                {summary ? <span className="text-muted">{summary}</span> : null}
              </p>
              {item.note ? (
                <p className="text-ink mt-1 text-[0.88rem] leading-relaxed break-words whitespace-pre-wrap">
                  {item.note}
                </p>
              ) : null}
              <p className="text-subtle mt-1 text-[0.78rem]">
                {formatDateTime(item.occurred_at)}
                {item.actor_label ? ` · ${item.actor_label}` : item.is_system ? ' · by the website' : ''}
                {byHand ? ' · recorded by hand' : ''}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
