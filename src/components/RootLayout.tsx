import type { Metadata, Viewport } from 'next';
import { Hind_Siliguri, Sora } from 'next/font/google';
import { bootScript } from '@/lib/boot-script';
import '@/app/globals.css';
import { publicSiteUrl } from '@/lib/site-url';
import type { Lang } from '@/lib/i18n';

const hind = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind',
  display: 'swap',
});

const sora = Sora({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-sora',
  display: 'swap',
});


// Page titles and descriptions are set per language in src/components/site/metadata.ts.
// The tab icon comes from src/app/icon.png and apple-icon.png (made from the logo).
export const metadata: Metadata = {
  metadataBase: publicSiteUrl(),
  title: 'Research & Beyond',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#050c26' },
    { media: '(prefers-color-scheme: dark)', color: '#050c26' },
  ],
};

export default function RootLayout({ children, lang }: { children: React.ReactNode; lang: Lang }) {
  return (
    <html lang={lang} className={`${hind.variable} ${sora.variable}`} suppressHydrationWarning>
      {/* Next's rule targets metadata in <head>; this holds only the pre-paint theme
          script, which must run before the first paint to avoid a flash of the wrong
          theme. Page metadata still goes through the Metadata API. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        {/* sets the dark/light theme before the first paint — see src/lib/boot-script.ts */}
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
