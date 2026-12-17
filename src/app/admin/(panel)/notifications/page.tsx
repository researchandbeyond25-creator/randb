import Link from 'next/link';
import { markAllNotificationsRead, markNotificationRead } from '@/app/admin/comms-actions';
import { FilterBar } from '@/components/admin/kit/controls';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { notificationsFor, unreadCount } from '@/lib/comms/notifications';

export const dynamic = 'force-dynamic';

/**
 * GP-07.3 — the notification centre.
 *
 * Each notification is addressed either to one administrator or to whoever holds a named
 * permission, and the query enforces both, so nothing here crosses between people who
 * should not see each other's work.
 *
 * It is not real-time. The list is what the database held when this page was rendered —
 * there is no socket, no polling and no push — and the panel below says so rather than
 * implying a live feed.
 */

const VIEWS = [
  { value: '', label: 'Everything' },
  { value: 'unread', label: 'Unread' },
];

const TONE = { info: 'info', warning: 'warning', critical: 'danger' } as const;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('notifications.view');
  const params = await searchParams;
  const unreadOnly = params.view === 'unread';

  const [rows, unread] = await Promise.all([
    notificationsFor(identity, { unreadOnly, limit: 100 }),
    unreadCount(identity),
  ]);

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Operational alerts addressed to you or to your role."
        meta={unread > 0 ? <Pill tone="info">{unread} unread</Pill> : <Pill tone="neutral">all read</Pill>}
        actions={
          unread > 0 ? (
            <form action={markAllNotificationsRead}>
              <button type="submit" className="ad-btn ad-btn-ghost">
                Mark all as read
              </button>
            </form>
          ) : null
        }
      />

      {params.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {params.error}
        </InlineMessage>
      ) : params.saved ? (
        <InlineMessage tone="success" className="mb-5">
          {params.saved}
        </InlineMessage>
      ) : null}

      <InlineMessage tone="info">
        This list is what the database held when the page loaded. Nothing updates it while you watch — there is no live
        feed in this release — so reload to see anything newer. Read state is yours alone: marking a role notification
        read does not mark it read for anybody else.
      </InlineMessage>

      <Panel padded>
        <div className="space-y-3">
          <PanelHeader title="Alerts" description="Newest first. An alert is written by the action that caused it." />
          <FilterBar
            options={VIEWS}
            active={unreadOnly ? 'unread' : ''}
            hrefFor={(value) => (value ? '/admin/notifications?view=unread' : '/admin/notifications')}
            label="View"
          />
        </div>

        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={unreadOnly ? 'Nothing unread' : 'No notifications'}
              hint={
                unreadOnly
                  ? 'Everything addressed to you has been read.'
                  : 'Alerts appear here when an enquiry arrives, a lead is assigned to you, or a message you sent is refused by the mail server. Nothing in this release wakes up on a timer, so there are no scheduled reminders — overdue follow-ups are on the Operations health report instead.'
              }
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {rows.map((row) => (
              <li
                key={row.id}
                className="border-t pt-4 first:border-0 first:pt-0"
                style={{ borderColor: 'var(--rb-ad-line)' }}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <Pill tone={TONE[row.severity]}>{row.severity}</Pill>
                  <span className={`font-semibold ${row.read_at ? 'text-muted' : 'text-heading'}`}>{row.title}</span>
                  {row.read_at ? null : <Pill tone="info">new</Pill>}
                  {row.recipient_admin_id === null ? (
                    <Pill tone="neutral">{row.required_permission ? `role: ${row.required_permission}` : 'everyone'}</Pill>
                  ) : (
                    <Pill tone="neutral">you</Pill>
                  )}
                </div>
                {row.body ? <p className="text-muted mt-1.5 text-[0.88rem]">{row.body}</p> : null}
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <span className="text-subtle text-[0.8rem]">{new Date(row.created_at).toLocaleString('en-GB')}</span>
                  {row.link ? (
                    <Link href={row.link} className="text-signal text-[0.84rem] font-medium underline-offset-2 hover:underline">
                      Open
                    </Link>
                  ) : null}
                  {row.read_at ? null : (
                    <form action={markNotificationRead}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className="ad-btn ad-btn-ghost">
                        Mark as read
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
