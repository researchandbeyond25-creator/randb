import { revalidatePath } from 'next/cache';

/**
 * GP-04 — one place that knows which public paths a CMS change affects.
 *
 * Publishing is only half the job: if the public route keeps serving a cached render,
 * the owner publishes and sees nothing change, which is exactly the failure this batch
 * exists to remove. Every admin action that can alter public output calls one of these.
 *
 * Both language roots are always revalidated together. A record is bilingual, so a
 * change to it is a change to both pages, and revalidating only the one the admin
 * happens to be reading would leave the other stale.
 */

/** The two homepage roots. */
export function revalidateHome(): void {
  revalidatePath('/');
  revalidatePath('/en');
}

const COLLECTIONS: Record<string, string> = {
  products: 'products',
  projects: 'projects',
  case_studies: 'case-studies',
  services: 'services',
};

/**
 * A content record changed. Revalidates the homepage, the record's collection page and,
 * when the record has a slug, its detail page in both languages.
 *
 * The sitemap is revalidated too: an unpublished record has to leave it, and a newly
 * published one has to enter it, without waiting for a redeploy.
 */
export function revalidateRecord(table: string, slug?: string | null): void {
  revalidateHome();
  revalidatePath('/sitemap.xml');

  const segment = COLLECTIONS[table];
  if (!segment) return;

  revalidatePath(`/${segment}`);
  revalidatePath(`/en/${segment}`);
  if (slug) {
    revalidatePath(`/${segment}/${slug}`);
    revalidatePath(`/en/${segment}/${slug}`);
  }
}

/** Header, footer, navigation and announcement appear on every page. */
export function revalidateChrome(): void {
  revalidatePath('/', 'layout');
  revalidatePath('/en', 'layout');
  revalidateHome();
}

/**
 * Media changed. ALT text and captions are embedded in published snapshots, so a
 * change to a used asset can change rendered output; the delivery route is cached for
 * five minutes, which is the remaining staleness window and is documented as such.
 */
export function revalidateMedia(id: number): void {
  revalidatePath(`/api/media/${id}`);
  revalidateHome();
}
