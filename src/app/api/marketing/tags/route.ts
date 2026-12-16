import { NextResponse } from 'next/server';
import { requestConsent } from '@/lib/consent/server';
import { allows } from '@/lib/consent/state';
import { listIntegrations, publicConfig } from '@/lib/marketing/registry';

export const dynamic = 'force-dynamic';

/**
 * GP-06.3 — what the browser runtime is allowed to load, decided by the server.
 *
 * The runtime asks this endpoint instead of being told by a layout, for two reasons. The
 * public pages stay statically rendered, so nothing optional is decided at build time; and
 * the permission that governs the answer is read from the server's own signed cookie
 * rather than from anything the page could assert. A browser that posts
 * `{"marketing":true}` at this endpoint gets exactly what a browser that posts nothing
 * gets, because the request body is not read at all.
 *
 * An unresolved or stale decision returns an empty list. So does a resolved decision whose
 * categories are denied, and so does the shipped configuration, in which every destination
 * is disabled — three independent reasons for the same honest answer: nothing to load.
 */
export async function GET() {
  try {
    const { state, policy } = await requestConsent();
    const permitted = { analytics: allows(state, 'analytics'), marketing: allows(state, 'marketing') };

    // Not queried at all until at least one optional permission is in force: an unanswered
    // visitor's page should not cause a read of the integration table either.
    const tags =
      permitted.analytics || permitted.marketing
        ? publicConfig(await listIntegrations(), permitted)
        : [];

    return NextResponse.json(
      {
        consent: { status: state.status, ...permitted },
        policyVersion: policy?.version ?? null,
        tags,
      },
      {
        // Per-visitor and per-decision. A shared cache entry here would hand one visitor's
        // permissions to another.
        headers: { 'cache-control': 'no-store, private' },
      },
    );
  } catch {
    // The failure path denies. A site that cannot read its own configuration loads no tags.
    return NextResponse.json(
      { consent: { status: 'unresolved', analytics: false, marketing: false }, policyVersion: null, tags: [] },
      { headers: { 'cache-control': 'no-store, private' } },
    );
  }
}
