import PolicyPage, { policyMetadata } from '@/components/site/PolicyPage';
import type { PageQuery } from '@/lib/campaign';

export const metadata = policyMetadata('bn', 'cookies');

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <PolicyPage lang="bn" policy="cookies" query={await searchParams} />;
}
