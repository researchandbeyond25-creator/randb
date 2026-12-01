import PolicyPage, { policyMetadata } from '@/components/site/PolicyPage';
import type { PageQuery } from '@/lib/campaign';

export const metadata = policyMetadata('en', 'privacy');

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <PolicyPage lang="en" policy="privacy" query={await searchParams} />;
}
