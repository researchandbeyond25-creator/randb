import { requireAdmin } from '@/lib/auth';
import SingletonForm from '@/components/admin/cms/SingletonForm';
import { HERO } from '@/lib/cms/singletons';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  return <SingletonForm def={HERO} flash={await searchParams} />;
}
