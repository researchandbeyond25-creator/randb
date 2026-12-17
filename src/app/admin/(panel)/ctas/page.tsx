import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import Flash from '@/components/admin/Flash';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { IconExternal } from '@/components/admin/icons';
import { CTA_INTENTS, describeStoredDestination, listCtas } from '@/lib/cms/cta';

/**
 * GP-04 — the CTA Manager.
 *
 * A button is defined once here and chosen by key wherever it is needed, so changing
 * "Book a consultation" changes it everywhere rather than in however many records
 * repeated it.
 *
 * Two rules the list shows plainly: a button with no destination is never rendered on
 * the website, and a button that is turned off disappears from every record using it
 * rather than becoming a dead link.
 */

export const dynamic = 'force-dynamic';

const INTENT_LABEL = new Map(CTA_INTENTS.map((i) => [i.value, i.label]));

export default async function CtasPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;
  const rows = await listCtas();
  const active = rows.filter((r) => r.is_active).length;

  return (
    <>
      <PageHeader
        title="Calls to action"
        description="Every button on the website, defined once and reused."
        meta={
          <span className="text-muted text-[0.86rem]">
            {rows.length} button{rows.length === 1 ? '' : 's'} · {active} in use
          </span>
        }
        actions={
          <LinkButton href="/admin/ctas/new" variant="primary">
            Add a button
          </LinkButton>
        }
      />
      <Flash saved={flash.saved} deleted={flash.deleted} error={flash.error} />

      <Panel className="overflow-hidden">
        <PanelHeader title="Buttons" description="Choose one of these on a product, project, hero or footer." />
        {!rows.length ? (
          <EmptyState
            icon={<IconExternal size={22} />}
            title="No buttons yet"
            hint="Define the ones you use often — booking a consultation, asking for a quotation — and pick them by name on each record."
            href="/admin/ctas/new"
            cta="Add a button"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className="ad-th">Label</th>
                  <th className="ad-th">What it is for</th>
                  <th className="ad-th">Where it goes</th>
                  <th className="ad-th hidden lg:table-cell">Key</th>
                  <th className="ad-th">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="ad-td">
                      <Link href={`/admin/ctas/${row.id}`} className="font-semibold underline">
                        {row.label_en || row.label_bn || `Button ${row.id}`}
                      </Link>
                    </td>
                    <td className="ad-td">{INTENT_LABEL.get(row.intent) ?? row.intent}</td>
                    <td className="ad-td">{describeStoredDestination(row.destination)}</td>
                    <td className="ad-td hidden lg:table-cell">
                      <code className="ad-code">{row.key}</code>
                    </td>
                    <td className="ad-td">
                      {row.is_active ? <Pill tone="success">In use</Pill> : <Pill tone="neutral">Turned off</Pill>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-5">
        A button with no reachable destination is left out of the page rather than shown as a link that goes
        nowhere. Turning a button off removes it from every record that uses it.
      </InlineMessage>
    </>
  );
}
