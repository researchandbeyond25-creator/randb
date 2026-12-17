'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { assertPermission } from '@/lib/access/guard';
import { query, queryOne, transaction } from '@/lib/db';

/**
 * GP-06 — every write the marketing and consent screens make.
 *
 * The rules from GP-05's crm-actions.ts hold here too: an authorization check first in every
 * function, one transaction per change, and an error comes back as a message rather than
 * an exception. Three more apply to this file in particular:
 *
 * 4. **No action can switch off a consent check.** There is no parameter here, and no
 *    column behind one, that disables the permission engine. The only thing an
 *    administrator can change about enforcement is the wording of what is being asked.
 * 5. **No action accepts a credential.** Integration settings take a published identifier
 *    and the NAME of an environment variable. A token pasted into either is rejected by
 *    shape before it reaches the database.
 * 6. **No action accepts markup.** There is no field in this file whose value is rendered
 *    as HTML or placed inside a script.
 */

const CONSENT_PAGE = '/admin/marketing/consent';

function back(params: Record<string, string> = {}, page = CONSENT_PAGE): never {
  const search = new URLSearchParams(params).toString();
  redirect(`${page}${search ? `?${search}` : ''}`);
}

const text = (form: FormData, field: string, max = 2000) =>
  String(form.get(field) ?? '')
    .trim()
    .slice(0, max);

const int = (form: FormData, field: string) => {
  const value = Number(String(form.get(field) ?? '').trim());
  return Number.isFinite(value) ? Math.trunc(value) : NaN;
};

/**
 * Retention and expiry bounds.
 *
 * The same numbers are a CHECK constraint in migration 0005. Duplicated deliberately: the
 * constraint is what makes a bad value impossible, and this is what turns it into a
 * sentence the owner can read instead of a database error.
 */
const BOUNDS: Record<string, { min: number; max: number; label: string }> = {
  consent_lifetime_days: { min: 30, max: 730, label: 'How long a decision stands' },
  record_retention_days: { min: 90, max: 2555, label: 'Consent record retention' },
  visitor_retention_days: { min: 7, max: 800, label: 'Visitor identifier retention' },
  session_retention_days: { min: 7, max: 800, label: 'Session retention' },
  event_retention_days: { min: 7, max: 800, label: 'Event retention' },
  delivery_retention_days: { min: 7, max: 400, label: 'Delivery record retention' },
  session_timeout_minutes: { min: 5, max: 240, label: 'Session inactivity timeout' },
};

export async function saveConsentSettings(form: FormData) {
  const admin = await assertPermission('consent.manage');

  const values: Record<string, number> = {};
  for (const [field, bound] of Object.entries(BOUNDS)) {
    const value = int(form, field);
    if (!Number.isFinite(value)) back({ error: `${bound.label} must be a number.` });
    if (value < bound.min || value > bound.max) {
      back({ error: `${bound.label} must be between ${bound.min} and ${bound.max}.` });
    }
    values[field] = value;
  }

  await query(
    `UPDATE consent_settings SET
        consent_lifetime_days = $1, record_retention_days = $2, visitor_retention_days = $3,
        session_retention_days = $4, event_retention_days = $5, delivery_retention_days = $6,
        session_timeout_minutes = $7, updated_at = now(), updated_by = $8
      WHERE id = 1`,
    [
      values.consent_lifetime_days,
      values.record_retention_days,
      values.visitor_retention_days,
      values.session_retention_days,
      values.event_retention_days,
      values.delivery_retention_days,
      values.session_timeout_minutes,
      admin.id,
    ],
  );

  revalidatePath(CONSENT_PAGE);
  back({ saved: 'Retention and expiry settings saved.' });
}

/**
 * Edits the wording of the current policy version without creating a new one.
 *
 * Correcting a typo is not a material change, and forcing every visitor to answer again
 * for one would train them to click the nearest button. A material change is a new
 * version, published by the action below.
 */
export async function saveConsentCopy(form: FormData) {
  await assertPermission('consent.manage');
  const version = text(form, 'version', 40);
  if (!version) back({ error: 'The policy version is missing.' });

  const categories = {
    strictly_necessary: {
      title_bn: text(form, 'necessary_title_bn', 120),
      title_en: text(form, 'necessary_title_en', 120),
      body_bn: text(form, 'necessary_body_bn', 600),
      body_en: text(form, 'necessary_body_en', 600),
    },
    analytics: {
      title_bn: text(form, 'analytics_title_bn', 120),
      title_en: text(form, 'analytics_title_en', 120),
      body_bn: text(form, 'analytics_body_bn', 600),
      body_en: text(form, 'analytics_body_en', 600),
    },
    marketing: {
      title_bn: text(form, 'marketing_title_bn', 120),
      title_en: text(form, 'marketing_title_en', 120),
      body_bn: text(form, 'marketing_body_bn', 600),
      body_en: text(form, 'marketing_body_en', 600),
    },
  };

  const headlineBn = text(form, 'headline_bn', 200);
  const headlineEn = text(form, 'headline_en', 200);
  if (!headlineBn && !headlineEn) back({ error: 'The banner needs a heading in at least one language.' });

  const privacyPath = text(form, 'privacy_path', 200) || '/privacy';
  const cookiePath = text(form, 'cookie_path', 200) || '/cookies';
  // A path, not a URL. The database enforces this too; refusing here is what turns it
  // into an explanation rather than a 500.
  for (const [label, value] of [['Privacy page', privacyPath], ['Cookie page', cookiePath]] as const) {
    if (!value.startsWith('/') || value.startsWith('//') || value.includes(':')) {
      back({ error: `${label} must be a path on this site, such as /privacy.` });
    }
  }

  await query(
    `UPDATE consent_policies SET
        headline_bn = $2, headline_en = $3, body_bn = $4, body_en = $5,
        categories = $6::jsonb, privacy_path = $7, cookie_path = $8, updated_at = now()
      WHERE version = $1`,
    [
      version,
      headlineBn,
      headlineEn,
      text(form, 'body_bn', 2000),
      text(form, 'body_en', 2000),
      JSON.stringify(categories),
      privacyPath,
      cookiePath,
    ],
  );

  revalidatePath(CONSENT_PAGE);
  revalidatePath('/', 'layout');
  back({ saved: 'The wording of the current version was updated.' });
}

/**
 * Publishes a new policy version.
 *
 * Every decision taken against the old version becomes stale the moment this succeeds, so
 * the interface asks again and nothing optional runs in the meantime. That is the point of
 * it, and the reason it is a separate, deliberate action rather than a side effect of
 * editing text.
 *
 * The new version starts as a copy of the current one, so the owner publishes wording they
 * have already read rather than an empty banner.
 */
export async function publishConsentVersion(form: FormData) {
  await assertPermission('consent.manage');
  const version = text(form, 'new_version', 40);
  if (!/^[0-9A-Za-z.\-_]{1,40}$/.test(version)) {
    back({ error: 'Use a short version name such as 2027-01-10, with no spaces.' });
  }

  const existing = await queryOne<{ version: string }>('SELECT version FROM consent_policies WHERE version = $1', [
    version,
  ]);
  if (existing) back({ error: `Version ${version} already exists.` });

  try {
    await transaction(async (client) => {
      const current = await client.query<Record<string, unknown>>(
        `SELECT headline_bn, headline_en, body_bn, body_en, categories, privacy_path, cookie_path
           FROM consent_policies WHERE is_current LIMIT 1`,
      );
      const copy = current.rows[0] ?? {};
      await client.query('UPDATE consent_policies SET is_current = FALSE WHERE is_current');
      await client.query(
        `INSERT INTO consent_policies
           (version, is_current, effective_from, headline_bn, headline_en, body_bn, body_en,
            categories, privacy_path, cookie_path, change_summary_bn, change_summary_en)
         VALUES ($1, TRUE, now(), $2, $3, $4, $5, COALESCE($6::jsonb, '{}'::jsonb), $7, $8, $9, $10)`,
        [
          version,
          copy.headline_bn ?? '',
          copy.headline_en ?? '',
          copy.body_bn ?? '',
          copy.body_en ?? '',
          copy.categories ? JSON.stringify(copy.categories) : null,
          copy.privacy_path ?? '/privacy',
          copy.cookie_path ?? '/cookies',
          text(form, 'change_summary_bn', 1000),
          text(form, 'change_summary_en', 1000),
        ],
      );
    });
  } catch {
    back({ error: 'The new version could not be published. Try again.' });
  }

  revalidatePath(CONSENT_PAGE);
  revalidatePath('/', 'layout');
  back({ saved: `Version ${version} is now current. Visitors will be asked again.` });
}

// ---------------------------------------------------------------------------
// Advertising and analytics integrations
// ---------------------------------------------------------------------------

const INTEGRATIONS_PAGE = '/admin/marketing/integrations';

/**
 * Saves one adapter's configuration.
 *
 * What it will not accept:
 *
 *   * **'live'.** The mode options this action admits are 'disabled' and 'test'. Switching
 *     a destination live is a production activation step with its own checklist and its own
 *     authorization, not a dropdown on a local admin screen.
 *   * **A credential.** `credential_env` must look like an environment variable name. An
 *     access token does not, so a token pasted into that box is rejected rather than
 *     stored. There is no field here for the token itself.
 *   * **Markup.** The published identifier must match the platform's own id shape. Nothing
 *     that could be a script, a tag or an HTML fragment gets past it.
 */
export async function saveIntegration(form: FormData) {
  const admin = await assertPermission('marketing.integrations');
  const key = text(form, 'key', 40);
  const { ID_SHAPES, isIntegrationKey } = await import('@/lib/marketing/registry');
  if (!isIntegrationKey(key)) back({ error: 'Unknown integration.' }, INTEGRATIONS_PAGE);

  const mode = text(form, 'mode', 10);
  if (mode !== 'disabled' && mode !== 'test') {
    back(
      { error: 'Only "disabled" and "test" can be set here. Going live is a production activation step.' },
      INTEGRATIONS_PAGE,
    );
  }

  const publicId = text(form, 'public_id', 64);
  const shape = ID_SHAPES[key];
  if (publicId && shape && !shape.pattern.test(publicId)) {
    back({ error: `That does not look like ${shape.describe}.` }, INTEGRATIONS_PAGE);
  }
  if (publicId && !/^[A-Za-z0-9._-]{3,64}$/.test(publicId)) {
    back({ error: 'The identifier may contain only letters, digits, dots, dashes and underscores.' }, INTEGRATIONS_PAGE);
  }

  const credentialEnv = text(form, 'credential_env', 64);
  if (credentialEnv && !/^[A-Z][A-Z0-9_]{2,63}$/.test(credentialEnv)) {
    back(
      {
        error:
          'That must be the NAME of an environment variable, in capitals — for example META_CAPI_ACCESS_TOKEN. Never the token itself.',
      },
      INTEGRATIONS_PAGE,
    );
  }

  await query(
    `UPDATE marketing_integrations
        SET mode = $2, public_id = $3, credential_env = $4, updated_at = now(), updated_by = $5
      WHERE key = $1`,
    [key, mode, publicId, credentialEnv, admin.id],
  );

  revalidatePath(INTEGRATIONS_PAGE);
  back({ saved: 'Integration settings saved. Nothing is delivered while it is disabled or in test.' }, INTEGRATIONS_PAGE);
}

/**
 * Runs the local configuration check.
 *
 * It validates the shape of the identifier and whether the named credential exists in the
 * server environment. It does not contact the vendor, and the result it stores says so: a
 * local check cannot establish that a platform accepts a configuration, and reporting it as
 * if it could would be the most useful-looking false statement in the whole batch.
 */
export async function checkIntegration(form: FormData) {
  await assertPermission('marketing.integrations');
  const key = text(form, 'key', 40);
  const { checkConfiguration, getIntegration, isIntegrationKey } = await import('@/lib/marketing/registry');
  if (!isIntegrationKey(key)) back({ error: 'Unknown integration.' }, INTEGRATIONS_PAGE);

  const integration = await getIntegration(key);
  if (!integration) back({ error: 'Unknown integration.' }, INTEGRATIONS_PAGE);

  const result = checkConfiguration(integration);
  await query(
    `UPDATE marketing_integrations
        SET last_checked_at = now(), last_check_status = $2, last_check_detail = $3
      WHERE key = $1`,
    [key, result.status, result.detail],
  );

  revalidatePath(INTEGRATIONS_PAGE);
  back({ saved: `${integration.displayName}: ${result.detail}` }, INTEGRATIONS_PAGE);
}

// ---------------------------------------------------------------------------
// Campaign links
// ---------------------------------------------------------------------------

const LINKS_PAGE = '/admin/marketing/links';

/**
 * Saves a generated campaign link.
 *
 * A saved link is a string. It does not book, fund or activate advertising anywhere, and
 * the page it is saved from says so next to it.
 */
export async function saveCampaignLink(form: FormData) {
  const admin = await assertPermission('marketing.links');

  const label = text(form, 'label', 120);
  if (!label) back({ error: 'Give the link a label so it can be found again.' }, LINKS_PAGE);

  const destination = text(form, 'destination', 300) || '/';
  // A path on this site. Not a URL: a stored absolute destination is a redirect somebody
  // else controls, and these links get published.
  if (!destination.startsWith('/') || destination.startsWith('//') || destination.includes(':')) {
    back({ error: 'The destination must be a path on this site, such as /services.' }, LINKS_PAGE);
  }

  const utm: Record<string, string> = {};
  for (const field of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const value = text(form, field, 150);
    // The same characters a URL carries safely without encoding tricks. Anything else is a
    // parameter somebody will have to debug later.
    if (value && !/^[A-Za-z0-9._~ -]{1,150}$/.test(value)) {
      back({ error: `${field} may contain only letters, digits, spaces, dots, dashes and underscores.` }, LINKS_PAGE);
    }
    utm[field] = value;
  }
  if (!utm.utm_source || !utm.utm_medium) {
    back({ error: 'A campaign link needs at least a source and a medium.' }, LINKS_PAGE);
  }

  const preset = text(form, 'preset', 40) || 'custom';
  const allowed = ['facebook', 'instagram', 'google_ads', 'youtube', 'organic_social', 'email', 'referral', 'custom'];
  if (!allowed.includes(preset)) back({ error: 'Unknown preset.' }, LINKS_PAGE);

  await query(
    `INSERT INTO campaign_links (label, destination, utm_source, utm_medium, utm_campaign, utm_content, utm_term, preset, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      label,
      destination,
      utm.utm_source,
      utm.utm_medium,
      utm.utm_campaign,
      utm.utm_content,
      utm.utm_term,
      preset,
      admin.id,
    ],
  );

  revalidatePath(LINKS_PAGE);
  back({ saved: 'Link saved. It is a link, not a live campaign.' }, LINKS_PAGE);
}

export async function deleteCampaignLink(form: FormData) {
  await assertPermission('marketing.links');
  const id = Number(String(form.get('id') ?? ''));
  if (!Number.isInteger(id) || id <= 0) back({ error: 'Unknown link.' }, LINKS_PAGE);
  // Only ever a campaign link, only ever by id. This is the one delete in GP-06, and it
  // removes a row an administrator created on this screen.
  await query('DELETE FROM campaign_links WHERE id = $1', [id]);
  revalidatePath(LINKS_PAGE);
  back({ saved: 'Link removed.' }, LINKS_PAGE);
}
