import RootLayout from '@/components/RootLayout';
import ConsentBanner from '@/components/site/consent/ConsentBanner';
import Tracker from '@/components/site/analytics/Tracker';
import TagRuntime from '@/components/site/marketing/TagRuntime';
import { SiteStructuredData } from '@/components/site/StructuredData';
export { metadata, viewport } from '@/components/RootLayout';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RootLayout lang="bn">
      {children}
      {/* GP-06.1. Loads its own state after the page, so these routes stay static and
          nothing optional can run before a decision exists. */}
      <ConsentBanner lang="bn" />
      {/* Starts only on a resolved analytics permission; see the component. */}
      <Tracker lang="bn" />
      {/* GP-06.3 — advertising and analytics tags. Loads nothing until the server says a
          category is permitted, and nothing at all while every destination is disabled. */}
      <TagRuntime />
      {/* GP-07.2 — Organization and WebSite, emitted once for the whole language tree. */}
      <SiteStructuredData lang="bn" />
    </RootLayout>
  );
}
