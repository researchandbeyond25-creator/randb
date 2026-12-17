import { requirePermission } from '@/lib/access/guard';
import SingletonForm from '@/components/admin/cms/SingletonForm';
import { HERO } from '@/lib/cms/singletons';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requirePermission('content.view');
  return <SingletonForm def={HERO} flash={await searchParams} />;
}
