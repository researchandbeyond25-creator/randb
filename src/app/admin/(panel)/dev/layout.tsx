import { notFound } from 'next/navigation';
import { InlineMessage } from '@/components/admin/kit/feedback';

export const metadata = { title: 'Development preview — Admin', robots: { index: false, follow: false } };

/**
 * GP-03 — containment for the development-only admin previews.
 *
 * Everything under /admin/dev is a design preview, not a working feature. It must not
 * exist in production, so this layout calls notFound() there — the same guard GP-02B
 * used for the public showcase, applied once at the segment root so no child route can
 * forget it. The navigation entries that point here are also filtered out of the
 * sidebar in a production build, so the links disappear with the pages.
 *
 * On top of that, these pages change nothing: they render components and read the
 * existing section registry. There is no temporary CMS, no localStorage content store
 * and no second section registry behind them.
 */
export default function DevPreviewLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <>
      <InlineMessage tone="warning" className="mb-5">
        <strong>Development preview.</strong> Nothing on this page is saved, and these pages do not exist in the
        live site. They are here so the design can be reviewed before the features behind it are built.
      </InlineMessage>
      {children}
    </>
  );
}
