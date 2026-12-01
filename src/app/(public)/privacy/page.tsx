import PolicyPage, { policyMetadata } from '@/components/site/PolicyPage';
import type { PageQuery } from '@/lib/campaign';

export const metadata = policyMetadata('bn', 'privacy');

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <PolicyPage lang="bn" policy="privacy" query={await searchParams} />;
}
