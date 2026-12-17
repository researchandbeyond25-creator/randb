import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import Flash from '@/components/admin/Flash';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { EmptyState, InlineMessage } from '@/components/admin/kit/feedback';
import { IconLayout } from '@/components/admin/icons';
import { listNav, NAV_LOCATIONS, type NavRow } from '@/lib/cms/nav';
import { describeStoredDestination } from '@/lib/cms/cta';

/**
 * GP-04 — the Navigation Manager.
 *
 * Three menus in one list: the header, the footer and the legal strip. A link reaches
 * the website only when it is published and visible AND its destination resolves to a
 * real address — the same rule a call to action follows, so neither can render a dead
 * link.
 *
 * With nothing published the site keeps its built-in menus. That is deliberate: a
 * half-built menu should not replace a working one, and a site with no navigation at
 * all would be worse than the default.
 */

export const dynamic = 'force-dynamic';

function Rows({ rows, all }: { rows: NavRow[]; all: NavRow[] }) {
  return (
    <ul>
      {rows.map((row) => {
        const children = all.filter((r) => r.parent_id === row.id);
        return (
          <li key={row.id} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span className="text-subtle w-8 shrink-0 text-[0.8rem] tabular-nums">{row.sort_order}</span>
              <span className="min-w-0 flex-1">
                <Link
                  href={`/admin/pages/navigation/${row.id}`}
                  className="text-heading block text-[0.92rem] font-semibold underline"
                >
                  {row.label_en || row.label_bn || 'Untitled link'}
                </Link>
                <span className="text-subtle block text-[0.8rem]">
                  {describeStoredDestination(row.destination)}
                  {row.label_bn && row.label_en ? ' · Bangla + English' : ' · one language only'}
                </span>
              </span>
              <span className="flex shrink-0 flex-wrap gap-2">
                {row.status === 'published' && row.is_visible ? (
                  <Pill tone="success">On the website</Pill>
                ) : row.status === 'published' ? (
                  <Pill tone="neutral">Hidden</Pill>
                ) : (
                  <Pill tone="neutral">Draft</Pill>
                )}
              </span>
            </div>
            {children.length ? (
              <ul className="pb-2 pl-10">
                {children.map((child) => (
                  <li key={child.id} className="flex flex-wrap items-center gap-3 px-4 py-1.5">
                    <span className="text-subtle text-[0.8rem]">↳</span>
                    <Link href={`/admin/pages/navigation/${child.id}`} className="text-[0.88rem] underline">
                      {child.label_en || child.label_bn || 'Untitled link'}
                    </Link>
                    <span className="text-subtle text-[0.78rem]">{describeStoredDestination(child.destination)}</span>
                    {child.status === 'published' && child.is_visible ? null : (
                      <Pill tone="neutral">Not shown</Pill>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default async function NavigationPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const flash = await searchParams;
  const all = await listNav();
  const live = all.filter((r) => r.status === 'published' && r.is_visible).length;

  return (
    <>
      <PageHeader
        title="Navigation"
        description="The header menu, the footer links and the legal links."
        meta={
          <span className="text-muted text-[0.86rem]">
            {all.length} link{all.length === 1 ? '' : 's'} · {live} on the website
          </span>
        }
        actions={
          <LinkButton href="/admin/pages/navigation/new" variant="primary">
            Add a link
          </LinkButton>
        }
      />
      <Flash saved={flash.saved} deleted={flash.deleted} error={flash.error} />

      {!live ? (
        <InlineMessage tone="info" className="mb-5">
          Nothing is published yet, so the website still shows its standard menus. As soon as one header link is
          published, your header menu replaces the standard one entirely — so publish the whole menu, not one
          link.
        </InlineMessage>
      ) : null}

      {NAV_LOCATIONS.map((location) => {
        const rows = all.filter((r) => r.location === location.value && r.parent_id === null);
        return (
          <Panel key={location.value} className="mb-5 overflow-hidden">
            <PanelHeader
              title={location.label}
              description={
                location.value === 'header'
                  ? 'Shown in the top bar. A link can have one level of submenu beneath it.'
                  : location.value === 'footer'
                    ? 'The “Sections” column in the footer.'
                    : 'The small links beside the copyright line.'
              }
            />
            {rows.length ? (
              <Rows rows={rows} all={all} />
            ) : (
              <EmptyState
                icon={<IconLayout size={22} />}
                title="No links here yet"
                hint="Until one is published this menu keeps its standard links."
                href="/admin/pages/navigation/new"
                cta="Add a link"
              />
            )}
          </Panel>
        );
      })}
    </>
  );
}
