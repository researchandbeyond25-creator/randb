import RootLayout from '@/components/RootLayout';
export { metadata, viewport } from '@/components/RootLayout';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootLayout lang="bn">{children}</RootLayout>;
}
