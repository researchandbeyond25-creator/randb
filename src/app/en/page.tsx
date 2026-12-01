import LandingPage, { landingMetadata } from '@/components/site/LandingPage';
import { campaignQuery, type PageQuery } from '@/lib/campaign';

export const dynamic = 'force-dynamic';
export const metadata = landingMetadata('en');

export default async function HomePage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  return <LandingPage lang="en" campaign={campaignQuery(await searchParams)} />;
}
