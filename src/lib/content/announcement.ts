import type { AnnouncementContent } from './types';

/**
 * GP-02B — decides whether an announcement is inside its configured window.
 *
 * This runs where the content bundle is built, not inside the component. Reading the
 * clock during render makes a component impure: the same props could produce different
 * output on two renders, and the server and client could disagree. Resolving it once,
 * server-side, keeps the bar a pure function of its props.
 */
export function resolveAnnouncement(
  announcement: AnnouncementContent | null,
  now: number = Date.now(),
): AnnouncementContent | null {
  if (!announcement?.message) return null;

  const startsAt = announcement.starts_at ? Date.parse(announcement.starts_at) : null;
  const endsAt = announcement.ends_at ? Date.parse(announcement.ends_at) : null;

  // An unparseable date is ignored rather than treated as "now", so a typo in the CMS
  // cannot silently hide an announcement or publish one early.
  if (startsAt !== null && !Number.isNaN(startsAt) && now < startsAt) return null;
  if (endsAt !== null && !Number.isNaN(endsAt) && now > endsAt) return null;

  return announcement;
}
