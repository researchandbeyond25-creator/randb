import RootLayout from '@/components/RootLayout';
import ConsentBanner from '@/components/site/consent/ConsentBanner';
import Tracker from '@/components/site/analytics/Tracker';
import TagRuntime from '@/components/site/marketing/TagRuntime';
import { SiteStructuredData } from '@/components/site/StructuredData';
export { metadata, viewport } from '@/components/RootLayout';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RootLayout lang="en">
      {children}
      {/* GP-06.1 — see the Bangla layout for why this loads client-side. */}
      <ConsentBanner lang="en" />
      <Tracker lang="en" />
      {/* GP-06.3 — see the Bangla layout. */}
      <TagRuntime />
      {/* GP-07.2 — Organization and WebSite, emitted once for the whole language tree. */}
      <SiteStructuredData lang="en" />
    </RootLayout>
  );
}
