import { requirePermission } from '@/lib/access/guard';
import SingletonForm from '@/components/admin/cms/SingletonForm';
import { FINAL_CTA } from '@/lib/cms/singletons';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requirePermission('content.view');
  return <SingletonForm def={FINAL_CTA} flash={await searchParams} />;
}
