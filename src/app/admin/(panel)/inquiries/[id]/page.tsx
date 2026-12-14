import { permanentRedirect } from 'next/navigation';

/**
 * GP-05 — the old project-request page, kept as a forward.
 *
 * Replaced by the lead workspace at `/admin/leads/[id]`, which shows everything this page
 * did — the customer, what they asked for, their attachments, the note — and the stage,
 * owner, qualification, follow-ups, attribution, notifications and full history besides.
 *
 * The id is the same record, so an existing link or bookmark lands on the same lead.
 */
export default async function InquiryDetailRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { saved, error } = await searchParams;
  const next = new URLSearchParams();
  if (saved) next.set('saved', 'Changes saved.');
  if (error) next.set('error', error);
  const qs = next.toString();
  permanentRedirect(`/admin/leads/${Number(id) || 0}${qs ? `?${qs}` : ''}`);
}
