import LandingPage, { landingMetadata } from '@/components/site/LandingPage';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { resolveConversion } from '@/lib/crm/capture';

export const dynamic = 'force-dynamic';
// The homepage's metadata now reads the owner's SEO overrides from the database, so it
// is produced per request by generateMetadata rather than exported as a constant.
export const generateMetadata = () => landingMetadata('bn');

export default async function HomePage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  // GP-05: a call to action elsewhere on the site may name what the visitor wants and
  // which record they were looking at. Both are resolved here, on the server, so the
  // form is handed a checked context — see src/lib/crm/capture.ts.
  const query = await searchParams;
  return (
    <LandingPage
      lang="bn"
      campaign={campaignQuery(query)}
      conversion={await resolveConversion(query)}
    />
  );
}
