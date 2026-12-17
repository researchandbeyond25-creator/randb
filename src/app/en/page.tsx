import LandingPage, { landingMetadata } from '@/components/site/LandingPage';
import { campaignQuery, type PageQuery } from '@/lib/campaign';
import { resolveConversion } from '@/lib/crm/capture';

export const dynamic = 'force-dynamic';
// The homepage's metadata now reads the owner's SEO overrides from the database, so it
// is produced per request by generateMetadata rather than exported as a constant.
export const generateMetadata = () => landingMetadata('en');

export default async function HomePage({ searchParams }: { searchParams: Promise<PageQuery> }) {
  // GP-05: see the Bangla homepage — the conversion context is resolved on the server so
  // the form never trusts the query string it was opened with.
  const query = await searchParams;
  return (
    <LandingPage
      lang="en"
      campaign={campaignQuery(query)}
      conversion={await resolveConversion(query)}
    />
  );
}
