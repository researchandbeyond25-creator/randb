import RootLayout from '@/components/RootLayout';
export { viewport } from '@/components/RootLayout';

/**
 * GP-02B — root layout for the development-only showcase preview.
 *
 * Deliberately does NOT re-export the site metadata: the preview supplies its own,
 * with `noindex, nofollow`, so no canonical URL, OpenGraph card or language alternate
 * from the real site is ever attached to a page full of synthetic content.
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootLayout lang="en">{children}</RootLayout>;
}
