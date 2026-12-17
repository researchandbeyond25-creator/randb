import { requirePermission } from '@/lib/access/guard';
import { PageHeader } from '@/components/admin/kit/surfaces';
import ComponentGallery from './ComponentGallery';

/**
 * GP-03 — the admin component library.
 *
 * Every shared component rendered in each of its states, so the design can be reviewed
 * and a regression is visible in one screenshot. Development only; the layout above
 * this page returns notFound() in production.
 */
export default async function ComponentLibraryPage() {
  await requirePermission('settings.view');

  return (
    <>
      <PageHeader
        title="Component library"
        description="Every shared admin component, in each of its states. Sample data only — nothing here is saved."
      />
      <ComponentGallery />
    </>
  );
}
