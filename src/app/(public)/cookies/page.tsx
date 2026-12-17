import PolicyPage, { policyMetadata } from '@/components/site/PolicyPage';
import type { PageQuery } from '@/lib/campaign';

// GP-07.5: rendered per request so the strict Content-Security-Policy in `src/proxy.ts`
// can apply its nonce. A statically generated page has no request to take a nonce from, so
// its inline framework bootstrap would be refused and the page would not hydrate — which
// on this page would leave the consent control inert.
export const dynamic = 'force-dynamic';

export const metadata = policyMetadata('bn', 'cookies');

export default async function Page({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <PolicyPage lang="bn" policy="cookies" query={await searchParams} />;
}
