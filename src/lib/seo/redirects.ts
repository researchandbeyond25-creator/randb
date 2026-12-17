import { query, queryOne } from '../db';

/**
 * GP-07.2 — the redirect registry.
 *
 * ## Where a redirect is applied, and why not in the proxy
 *
 * Next 16's proxy (the former middleware) is the obvious place, and it is the wrong one
 * here: the proxy runtime has no database access by design, so resolving an owner-editable
 * registry there would mean either a network call on every request or a stale snapshot.
 * Instead a redirect is resolved when a request has already failed to match a route — in
 * the `not-found` boundary, which runs in Node with the database available.
 *
 * Three consequences, each of which is a property rather than a workaround:
 *
 *   * **A redirect costs nothing on a normal request.** Only a 404 pays for the lookup, and
 *     that lookup is one indexed primary-key read.
 *   * **A redirect can never shadow a real page.** If the path resolves to something, the
 *     page wins. Combined with the reserved-prefix constraint in migration 0010, the
 *     registry cannot take the admin panel, the API or an asset route offline — not by
 *     mistake and not deliberately.
 *   * **The status codes available are 307 and 308.** A server component redirects through
 *     Next's `redirect()`/`permanentRedirect()`, which emit 307 and 308. Those are the
 *     method-preserving equivalents of 302 and 301 and are what a crawler treats as
 *     temporary and permanent respectively. The registry stores whichever of the four the
 *     owner chose and this resolver maps 301 and 308 to permanent, 302 and 307 to
 *     temporary; the admin screen says so rather than implying a literal 301 is sent.
 *
 * ## Loops and chains
 *
 * Checked at write time, where it can be refused with an explanation, and again here, where
 * the only safe answer is to stop. `resolveRedirect` follows at most one hop: if a
 * destination is itself a redirect source, the request is sent to that destination anyway
 * and the second hop resolves on the next request. Following a chain server-side would turn
 * one bad pair of rows into an unbounded loop inside a single request.
 */

export type RedirectRow = {
  id: number;
  source_path: string;
  destination: string;
  status_code: number;
  is_enabled: boolean;
  note: string;
  hit_count: string | number;
  last_hit_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RedirectMatch = { destination: string; permanent: boolean; id: number };

/** Strips the query string and a trailing slash, which is how `source_path` is stored. */
export function normalizeSource(path: string): string {
  const withoutQuery = path.split('?')[0].split('#')[0];
  if (withoutQuery.length > 1 && withoutQuery.endsWith('/')) return withoutQuery.slice(0, -1);
  return withoutQuery;
}

/**
 * The redirect for a path, if one is enabled.
 *
 * The English form of a path is tried as well as the Bangla form: a rule written for
 * `/old-service` should also move `/en/old-service`, because they are the same page in two
 * languages and an owner writing the rule is thinking about the page.
 */
export async function resolveRedirect(path: string): Promise<RedirectMatch | null> {
  const source = normalizeSource(path);
  if (!source.startsWith('/')) return null;

  const candidates = source.startsWith('/en/') ? [source, source.slice(3)] : [source];
  const row = await queryOne<{ id: number; destination: string; status_code: number }>(
    `SELECT id, destination, status_code
       FROM url_redirects
      WHERE is_enabled AND source_path = ANY($1::text[])
      ORDER BY array_position($1::text[], source_path)
      LIMIT 1`,
    [candidates],
  ).catch(() => null);
  if (!row) return null;

  // A rule written against the Bangla path moves the English page to the English
  // destination, so a visitor is not thrown into the other language by a redirect.
  const destination =
    source.startsWith('/en/') && !row.destination.startsWith('/en')
      ? `/en${row.destination}`
      : row.destination;

  return { id: row.id, destination, permanent: row.status_code === 301 || row.status_code === 308 };
}

/**
 * Records that a redirect fired.
 *
 * Best-effort and deliberately not awaited by the caller's critical path: a counter is not
 * worth delaying a redirect for, and a failed count must never turn a redirect into an
 * error page.
 */
export async function noteRedirectHit(id: number): Promise<void> {
  await query('UPDATE url_redirects SET hit_count = hit_count + 1, last_hit_at = now() WHERE id = $1', [id]).catch(
    () => undefined,
  );
}

export type RedirectProblem = {
  kind: 'loop' | 'chain' | 'duplicate' | 'self' | 'shadowed';
  source: string;
  detail: string;
};

/**
 * Problems across the whole registry, for the admin screen.
 *
 * A chain is reported rather than refused: `a -> b` and `b -> c` are both individually
 * reasonable, and an owner who has just moved a page twice has not made a mistake. What
 * they have made is a redirect that costs two requests, and the screen says so.
 */
export async function redirectProblems(): Promise<RedirectProblem[]> {
  const rows = await query<RedirectRow>('SELECT * FROM url_redirects ORDER BY source_path').catch(() => []);
  const bySource = new Map(rows.map((row) => [row.source_path, row]));
  const problems: RedirectProblem[] = [];

  for (const row of rows) {
    const target = normalizeSource(row.destination);
    if (target === row.source_path) {
      problems.push({ kind: 'self', source: row.source_path, detail: 'The destination is the source.' });
      continue;
    }
    const next = bySource.get(target);
    if (!next) continue;
    if (normalizeSource(next.destination) === row.source_path) {
      problems.push({
        kind: 'loop',
        source: row.source_path,
        detail: `${row.source_path} → ${target} → ${row.source_path}. A visitor would bounce between the two.`,
      });
    } else {
      problems.push({
        kind: 'chain',
        source: row.source_path,
        detail: `${row.source_path} → ${target} → ${next.destination}. Point the first rule straight at the final destination to save a request.`,
      });
    }
  }
  return problems;
}

/**
 * Whether a proposed rule is acceptable, with the reason when it is not.
 *
 * Called by the server action before writing. The database constraints cover shape, the
 * reserved prefixes and self-loops; this adds the checks that need to see other rows.
 */
export async function validateRedirect(input: {
  id?: number;
  source: string;
  destination: string;
}): Promise<string | null> {
  const source = normalizeSource(input.source);
  const destination = input.destination.trim();

  if (!/^\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/.test(source)) {
    return 'The source must be a path on this site, such as /old-page.';
  }
  if (!/^\/[A-Za-z0-9/_?=&.#-]*$/.test(destination)) {
    return 'The destination must be a path on this site. A redirect cannot point at another website.';
  }
  if (destination.startsWith('//')) return 'A destination starting with // would point at another website.';
  if (normalizeSource(destination) === source) return 'The destination is the same as the source.';

  const clash = await queryOne<{ id: number }>('SELECT id FROM url_redirects WHERE source_path = $1', [source]);
  if (clash && clash.id !== input.id) return `A redirect for ${source} already exists.`;

  const back = await queryOne<{ destination: string }>(
    'SELECT destination FROM url_redirects WHERE source_path = $1 AND is_enabled',
    [normalizeSource(destination)],
  );
  if (back && normalizeSource(back.destination) === source) {
    return `That would create a loop: ${normalizeSource(destination)} already redirects back to ${source}.`;
  }
  return null;
}
