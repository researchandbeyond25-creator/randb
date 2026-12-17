import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { InlineMessage } from '@/components/admin/kit/feedback';
import PreviewFrames from '@/components/admin/cms/PreviewFrames';
import { pageState } from '@/lib/cms/page';
import { formatDateTime } from '@/lib/format';

/**
 * GP-04 — the draft preview, as the owner will check it.
 *
 * Both languages, both themes and three widths, each in a real frame rendering the real
 * page rather than a mock-up. The frames load `/preview/bn` and `/preview/en`, which are
 * behind the admin session; a visitor cannot reach either.
 */

export const dynamic = 'force-dynamic';

export default async function PreviewPage() {
  await requirePermission('content.view');
  const state = await pageState();

  return (
    <>
      <PageHeader
        title="Preview the draft"
        description="The homepage exactly as publishing it would produce it. Nothing here is visible to visitors."
        meta={
          <span className="text-muted text-[0.86rem]">
            {state.publishedAt
              ? state.dirty
                ? `The live page was published ${formatDateTime(state.publishedAt)} and does not include these changes.`
                : `Matches the live page, published ${formatDateTime(state.publishedAt)}.`
              : 'The live page is still the standard layout.'}
          </span>
        }
        actions={
          <Link href="/admin/pages/home" className="ad-btn ad-btn-ghost">
            Back to the homepage
          </Link>
        }
      />

      <InlineMessage tone="info" className="mb-5">
        A frame is a real browser window, so the page inside it behaves as it will on the website: links work,
        the menu opens, and the form can be focused. Avoid submitting the form from here — it would create a
        real project request.
      </InlineMessage>

      <Panel className="overflow-hidden">
        <PanelHeader title="Draft" description="Choose a language, a theme and a width." />
        <PreviewFrames />
      </Panel>
    </>
  );
}
