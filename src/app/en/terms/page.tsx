import PolicyPage, { policyMetadata } from '@/components/site/PolicyPage';
import type { PageQuery } from '@/lib/campaign';

export const metadata = policyMetadata('en', 'terms');

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <PolicyPage lang="en" policy="terms" query={await searchParams} />;
}
