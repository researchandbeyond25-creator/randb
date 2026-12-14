import { InlineMessage } from '@/components/admin/kit/feedback';

/**
 * GP-05 — the confirmation banner for CRM actions.
 *
 * Separate from the CMS `Flash` on purpose. That one maps a short code to a sentence about
 * the website ("Published. The website now shows it."), and its fallback says the website
 * changed — which would be wrong for every action here, because nothing in the CRM is
 * public. A CRM action already knows what it did ("Moved to Qualified"), so it passes the
 * sentence and this renders it.
 *
 * The text arrives in the query string, so it is rendered as text and never as markup.
 */
export default function CrmFlash({ saved, error }: { saved?: string; error?: string }) {
  if (error) {
    return (
      <InlineMessage tone="danger" className="mb-5">
        {error}
      </InlineMessage>
    );
  }
  if (!saved) return null;
  return (
    <InlineMessage tone="success" className="mb-5">
      {saved}
    </InlineMessage>
  );
}
