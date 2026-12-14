import { permanentRedirect } from 'next/navigation';

/**
 * GP-05 — the old project-requests list, kept as a forward.
 *
 * The CRM at `/admin/leads` replaced this screen: it reads the same `inquiries` table,
 * with stage, ownership, qualification, follow-ups and attribution on top. Two lists over
 * one table is how an owner ends up working a lead in one place that is already closed in
 * the other, so this route no longer renders — it forwards.
 *
 * The old status filter is translated rather than dropped, because the links that use it
 * are the dashboard's own cards and whatever the owner has bookmarked:
 *
 *   pending    → the New inquiry stage
 *   in_review  → everything still open
 *   completed  → everything closed
 *
 * `permanentRedirect` rather than `redirect`: this move is not temporary, and a 308 lets a
 * bookmark update itself.
 */

const STAGE_FOR_STATUS: Record<string, string> = {
  pending: 'new',
  in_review: 'open',
  completed: 'closed',
};

export default async function InquiriesRedirect({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; deleted?: string }>;
}) {
  const { status, q, page, deleted } = await searchParams;
  const next = new URLSearchParams();
  const stage = status ? STAGE_FOR_STATUS[status] : undefined;
  if (stage) next.set('stage', stage);
  if (q) next.set('q', q);
  if (page) next.set('page', page);
  if (deleted) next.set('saved', 'The lead and everything attached to it have been deleted.');
  const qs = next.toString();
  permanentRedirect(qs ? `/admin/leads?${qs}` : '/admin/leads');
}
