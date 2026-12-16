/**
 * GP-06.2 — retention cleanup for the optional data.
 *
 *   node --env-file=.env scripts/analytics-cleanup.mjs            what WOULD be removed
 *   node --env-file=.env scripts/analytics-cleanup.mjs --apply    remove it
 *
 * Dry run is the default, and that is deliberate: a retention job is a deletion job, and a
 * deletion job whose default is to delete will eventually be run by somebody who meant to
 * look first.
 *
 * What it removes, each by its own configured bound in `consent_settings`:
 *
 *   visitors            — identifiers not seen for `visitor_retention_days`, and every
 *                         identifier marked withdrawn. Sessions and events cascade.
 *   visitor_sessions    — sessions older than `session_retention_days`.
 *   analytics_events    — events older than `event_retention_days`.
 *   marketing_deliveries— delivery records older than `delivery_retention_days`.
 *   consent_records     — superseded records older than `record_retention_days`. A record
 *                         still in force is never removed, however old: it is the evidence
 *                         of what the visitor permitted.
 *
 * What it never touches: inquiries, leads, activities, follow-ups, notifications, CMS
 * content, administrators, or any row that is not one of the five above. There is no
 * branch in this file that reaches them.
 */
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const apply = process.argv.includes('--apply');

/**
 * One rule per kind of row.
 *
 * `count` and `remove` are written against the same predicate so the preview cannot
 * disagree with what the deletion does. Order matters: visitors first, because deleting a
 * visitor cascades to its sessions and events and the later counts should reflect that.
 */
const RULES = [
  {
    name: 'visitors (withdrawn)',
    where: 'withdrawn_at IS NOT NULL',
    table: 'visitors',
    bound: null,
    note: 'consent was withdrawn; removal is the point',
  },
  {
    name: 'visitors (not seen)',
    table: 'visitors',
    bound: 'visitor_retention_days',
    where: "last_seen_at < now() - ($1::int * interval '1 day')",
    note: 'sessions and events cascade with them',
  },
  {
    name: 'sessions',
    table: 'visitor_sessions',
    bound: 'session_retention_days',
    where: "started_at < now() - ($1::int * interval '1 day')",
  },
  {
    name: 'events',
    table: 'analytics_events',
    bound: 'event_retention_days',
    where: "occurred_at < now() - ($1::int * interval '1 day')",
  },
  {
    name: 'delivery records',
    table: 'marketing_deliveries',
    bound: 'delivery_retention_days',
    where: "created_at < now() - ($1::int * interval '1 day')",
  },
  {
    name: 'consent records (superseded)',
    table: 'consent_records',
    bound: 'record_retention_days',
    where: "superseded_at IS NOT NULL AND superseded_at < now() - ($1::int * interval '1 day')",
    note: 'a record still in force is never removed',
  },
];

/**
 * An allow-list of local hosts, read from the connection string itself rather than from an
 * environment flag. A deny-list fails open on a typo, and what it would be failing open
 * into here is deleting rows from a production database.
 */
function assertLocal(config) {
  let host = '';
  try {
    host = new URL(config.connectionString ?? '').hostname;
  } catch {
    host = '';
  }
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    throw new Error(`Refusing to run against "${host || 'an unreadable DATABASE_URL'}". This script is for a local database.`);
  }
  if (process.env.DATABASE_SSL === 'true') {
    throw new Error('DATABASE_SSL=true suggests a remote database. Refusing to run.');
  }
}

async function main() {
  const config = clientConfig();
  assertLocal(config);
  const client = new pg.Client(config);
  await client.connect();
  try {
    const settings = (await client.query('SELECT * FROM consent_settings WHERE id = 1')).rows[0];
    if (!settings) throw new Error('consent_settings has no row. Run the migrations first.');

    console.log(apply ? '— removing —' : '— dry run: nothing will be removed —');
    let total = 0;
    for (const rule of RULES) {
      const params = rule.bound ? [settings[rule.bound]] : [];
      const sql = `${apply ? 'DELETE' : 'SELECT COUNT(*)::int AS n'} FROM ${rule.table} WHERE ${rule.where}`;
      const result = await client.query(sql, params);
      const n = apply ? result.rowCount : result.rows[0].n;
      total += n;
      const bound = rule.bound ? ` (over ${settings[rule.bound]} days)` : '';
      const note = rule.note ? ` — ${rule.note}` : '';
      console.log(`  ${rule.name}${bound}: ${n}${note}`);
    }
    console.log(
      total === 0
        ? '✔ nothing is past its retention bound'
        : apply
          ? `✔ ${total} rows removed`
          : `${total} rows are past their bound. Re-run with --apply to remove them.`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
