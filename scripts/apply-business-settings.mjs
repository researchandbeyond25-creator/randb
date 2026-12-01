// Applies the owner-approved business configuration to the `settings` table.
//
// Usage:  node --env-file=.env scripts/apply-business-settings.mjs
//         node --env-file=.env.production scripts/apply-business-settings.mjs
//
// Safe to run more than once, and safe to run against the production database: it
// writes only the keys listed below and leaves every other setting, record and admin
// account untouched. Nothing here is secret — these are the public business details.
//
// Add `--dry-run` to print what would change without writing.
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const dryRun = process.argv.includes('--dry-run');

/** Owner-approved values. Keys must exist in SETTING_FIELDS (src/lib/settings.ts). */
const APPROVED = {
  company_name_en: 'Research & Beyond',
  company_name_bn: 'রিসার্চ অ্যান্ড বেয়ন্ড',
  tagline_en: 'Bridging cutting-edge research with next-gen IT, AI & data-driven solutions.',
  // No Bangla tagline was supplied; empty keeps the standard Bangla description.
  tagline_bn: '',
  contact_email: 'researchandbeyond.25@gmail.com',
  phone: '+8801841500542',
  // Country code + number, digits only, as the settings help text requires.
  whatsapp_number: '8801841500542',
  business_address: 'Dhanmondi, Dhaka, Bangladesh',
  business_hours: '24/7',
  response_time_en: 'Typically within 24 hours',
  response_time_bn: 'সাধারণত ২৪ ঘণ্টার মধ্যে',
  facebook_url: 'https://www.facebook.com/ResearchAndBeyond',
  linkedin_url: 'https://www.linkedin.com/company/research-beyond25',
  // Channels the business does not offer stay hidden.
  telegram_username: '',
  youtube_url: '',
  // Published only after the destinations above were checked.
  publish_contacts: 'yes',
  // Unverified social proof stays hidden.
  publish_testimonials: '',
  publish_stats: '',
};

// The same checks the website applies before showing a channel (src/lib/public-contacts.ts).
// Writing publish_contacts=yes alongside a value that would be rejected is a mistake, so
// fail loudly instead of publishing a half-configured contact block.
function validate() {
  const problems = [];
  const email = APPROVED.contact_email;
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) problems.push(`contact_email is not a valid address: ${email}`);
  if (!/^\+[1-9]\d{6,14}$/.test(APPROVED.phone)) problems.push(`phone is not in international format: ${APPROVED.phone}`);
  if (!/^\+?[1-9]\d{6,14}$/.test(APPROVED.whatsapp_number)) problems.push(`whatsapp_number is not a usable number: ${APPROVED.whatsapp_number}`);
  for (const [key, domain] of [['facebook_url', 'facebook.com'], ['linkedin_url', 'linkedin.com']]) {
    const raw = APPROVED[key];
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const ok = url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (url.hostname === domain || url.hostname === `www.${domain}`) && url.pathname.length > 1;
      if (!ok) problems.push(`${key} would be hidden by the website: ${raw}`);
    } catch {
      problems.push(`${key} is not a valid URL: ${raw}`);
    }
  }
  return problems;
}

const problems = validate();
if (problems.length) {
  console.error('✖ Refusing to write. Fix these first:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('✔ Approved contact destinations pass the website validation rules.');

const client = new pg.Client(clientConfig());

try {
  await client.connect();
  const { rows } = await client.query('SELECT key, value FROM settings');
  const current = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  const changes = Object.entries(APPROVED).filter(([key, value]) => (current[key] ?? '') !== value);
  if (!changes.length) {
    console.log('No changes needed; the database already holds the approved configuration.');
  }
  for (const [key, value] of changes) {
    const from = key in current ? JSON.stringify(current[key]) : '(unset)';
    console.log(`  ${dryRun ? 'would set' : 'set'} ${key}: ${from} -> ${JSON.stringify(value)}`);
  }

  if (!dryRun && changes.length) {
    await client.query('BEGIN');
    for (const [key, value] of changes) {
      await client.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, value],
      );
    }
    await client.query('COMMIT');
    console.log(`✔ Wrote ${changes.length} setting(s).`);
  }
  if (dryRun) console.log('Dry run: nothing was written.');
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('✖ Could not apply business settings:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
