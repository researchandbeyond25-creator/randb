/**
 * GP-07.5 — the retention review, and the bounded cleanup that follows it.
 *
 *   node --env-file=.env scripts/retention.mjs                     what is due, nothing removed
 *   node --env-file=.env scripts/retention.mjs --apply --policy=k  remove that policy's rows
 *   node --env-file=.env scripts/retention.mjs --apply --all       remove every enabled policy's rows
 *
 * Four rules, each of which exists because of a way this kind of script goes wrong:
 *
 * 1. **Dry run is the default.** A retention job is a deletion job. One whose default is to
 *    delete will eventually be run by somebody who meant to look first.
 * 2. **Nothing runs on a schedule.** There is no scheduler in this release. `last_run_at`
 *    is written only when a run actually happens, and the admin screens say "no scheduler"
 *    rather than implying a sweep that nothing performs.
 * 3. **Owner business records are out of reach.** Inquiries, leads, activities, follow-ups,
 *    CMS content and administrators are not addressable here — the `unconverted_inquiries`
 *    policy exists to record that there is deliberately no automatic rule, and this script
 *    refuses to act on it. Deleting a customer record stays a deliberate act in the CRM.
 * 4. **Every deletion is bounded.** Each statement removes at most `--limit` rows (default
 *    5000) so a run cannot hold a long lock or blow out a transaction.
 *
 * `scripts/analytics-cleanup.mjs` remains the GP-06 cleanup for the consent-governed
 * analytics tables, driven by the owner's configured windows in `consent_settings`. This
 * script covers the policy registry introduced in migration 0011 — the audit trail, the
 * rate-limit counters, the communication records — and reports on all of them in one place.
 * Where the two overlap, `analytics-cleanup.mjs` is authoritative because its bounds are
 * the ones the owner edits in the admin screens; this script reports those policies and
 * refuses to delete their rows itself.
 */
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const all = args.includes('--all');
const only = args.find((a) => a.startsWith('--policy='))?.split('=')[1] ?? null;
const limit = Number(args.find((a) => a.startsWith('--limit='))?.split('=')[1] ?? 5000);

/**
 * How each policy counts and deletes.
 *
 * `count` and `remove` share one predicate so the preview cannot disagree with the
 * deletion. A policy with `owned: true` is reported but never deleted by this script: it
 * either belongs to the GP-06 cleanup, which the owner configures, or to the owner's own
 * business records, which nothing sweeps.
 */
const HANDLERS = {
  admin_audit_log: {
    count: (days) => [`SELECT COUNT(*)::int AS n FROM admin_audit_log WHERE occurred_at < now() - ($1 || ' days')::interval`, [days]],
    remove: (days, cap) => [
      `DELETE FROM admin_audit_log
        WHERE id IN (SELECT id FROM admin_audit_log WHERE occurred_at < now() - ($1 || ' days')::interval LIMIT $2)`,
      [days, cap],
    ],
    // Migration 0008 refuses an ordinary DELETE on this table. The guard is released for
    // the statement only, inside the transaction, so an application bug can never delete an
    // audit entry while a deliberate retention run still can.
    guard: true,
  },
  rate_limit_buckets: {
    count: () => ['SELECT COUNT(*)::int AS n FROM rate_limit_buckets WHERE expires_at < now()', []],
    remove: (_days, cap) => [
      `DELETE FROM rate_limit_buckets
        WHERE ctid IN (SELECT ctid FROM rate_limit_buckets WHERE expires_at < now() LIMIT $1)`,
      [cap],
    ],
  },
  lead_communications: {
    // A communication attached to a lead that is still open is kept however old: it is the
    // record of what was said to a customer the business is still talking to.
    count: (days) => [
      `SELECT COUNT(*)::int AS n
         FROM lead_communications c
         JOIN inquiries i ON i.id = c.inquiry_id
        WHERE c.occurred_at < now() - ($1 || ' days')::interval
          AND i.stage IN ('converted','lost','disqualified','closed_unspecified')`,
      [days],
    ],
    remove: (days, cap) => [
      `DELETE FROM lead_communications
        WHERE id IN (
          SELECT c.id FROM lead_communications c
            JOIN inquiries i ON i.id = c.inquiry_id
           WHERE c.occurred_at < now() - ($1 || ' days')::interval
             AND i.stage IN ('converted','lost','disqualified','closed_unspecified')
           LIMIT $2)`,
      [days, cap],
    ],
  },
  visitor_identifiers: { owned: 'analytics-cleanup.mjs' },
  analytics_events: { owned: 'analytics-cleanup.mjs' },
  consent_records: { owned: 'analytics-cleanup.mjs' },
  marketing_deliveries: { owned: 'analytics-cleanup.mjs' },
  unconverted_inquiries: { owned: 'the CRM, deliberately and one record at a time' },
};

const client = new pg.Client(clientConfig());
await client.connect();

const { rows: policies } = await client.query(
  'SELECT key, label, target, keep_days, rule, is_enabled, last_run_at, last_run_rows FROM retention_policies ORDER BY key',
);

const url = new URL(process.env.DATABASE_URL ?? 'postgres://unknown/unknown');
console.log(`database: ${url.hostname}:${url.port || 5432}/${decodeURIComponent(url.pathname.slice(1))}`);
console.log(`mode: ${apply ? 'APPLY' : 'dry run (nothing will be removed)'}`);
console.log(`row cap per statement: ${limit}`);
console.log('');

let removedTotal = 0;
for (const policy of policies) {
  const handler = HANDLERS[policy.key];
  const selected = all || only === policy.key;

  if (!handler) {
    console.log(`${policy.key.padEnd(22)} no handler — reported only`);
    continue;
  }
  if (handler.owned) {
    console.log(`${policy.key.padEnd(22)} handled by ${handler.owned}`);
    continue;
  }
  if (policy.keep_days === null) {
    console.log(`${policy.key.padEnd(22)} no window configured — nothing to do`);
    continue;
  }

  const [countSql, countValues] = handler.count(policy.keep_days, limit);
  const due = (await client.query(countSql, countValues)).rows[0].n;
  const state = policy.is_enabled ? 'enabled' : 'disabled';
  const last = policy.last_run_at ? `last run ${new Date(policy.last_run_at).toISOString()} (${policy.last_run_rows} rows)` : 'never run';
  console.log(`${policy.key.padEnd(22)} keep ${String(policy.keep_days).padStart(5)}d  due ${String(due).padStart(7)}  ${state}, ${last}`);

  if (!apply || !selected || due === 0) continue;
  if (!policy.is_enabled) {
    console.log(`${' '.repeat(22)} skipped: the policy is disabled. Enable it before applying.`);
    continue;
  }

  const [removeSql, removeValues] = handler.remove(policy.keep_days, limit);
  await client.query('BEGIN');
  try {
    if (handler.guard) await client.query("SELECT set_config('rb.retention', 'on', true)");
    const result = await client.query(removeSql, removeValues);
    await client.query(
      'UPDATE retention_policies SET last_run_at = now(), last_run_rows = $2, updated_at = now() WHERE key = $1',
      [policy.key, result.rowCount],
    );
    await client.query('COMMIT');
    removedTotal += result.rowCount;
    console.log(`${' '.repeat(22)} removed ${result.rowCount} row${result.rowCount === 1 ? '' : 's'}`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(`${' '.repeat(22)} FAILED, rolled back: ${error.message}`);
    process.exitCode = 1;
  }
}

console.log('');
if (!apply) {
  console.log('Nothing was removed. Re-run with --apply and either --all or --policy=<key> to act on this report.');
} else {
  console.log(`Removed ${removedTotal} row${removedTotal === 1 ? '' : 's'} in total.`);
  console.log('No scheduler runs this script. The next cleanup happens when somebody runs it again.');
}

await client.end();
