import { requirePermission } from '@/lib/access/guard';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, FormActions, FormGrid, FormSection, fieldProps } from '@/components/admin/kit/form';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { publishConsentVersion, saveConsentCopy, saveConsentSettings } from '@/app/admin/marketing-actions';
import { consentSettings, consentTotals, currentPolicy } from '@/lib/consent/store';
import { query } from '@/lib/db';

/**
 * GP-06.1 — consent administration.
 *
 * What an administrator can change here: the wording the visitor is asked with, in both
 * languages; where "read the policy" points; how long a decision stands before it is asked
 * again; and how long each kind of optional record is kept.
 *
 * What an administrator cannot change here, and what there is deliberately no control for:
 *
 *   * Turning the consent requirement off. There is no switch, and no column behind one.
 *   * Pre-selecting a category for visitors. The defaults are in the schema.
 *   * Injecting a script, a tag or any HTML. No field on this page is rendered as markup.
 *
 * The integration-to-category mapping is shown rather than edited, because it is read from
 * the adapter registry: it is the answer to "what does allowing marketing actually permit?"
 * and it should come from the same row the enforcement reads.
 */

type Query = { saved?: string; error?: string };

type IntegrationRow = {
  key: string;
  display_name: string;
  vendor: string;
  surface: string;
  required_consent: string;
  mode: string;
};

export default async function ConsentAdminPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePermission('consent.view');
  const params = await searchParams;

  const [policy, settings, totals, integrations, versions] = await Promise.all([
    currentPolicy(),
    consentSettings(),
    consentTotals(),
    query<IntegrationRow>(
      `SELECT key, display_name, vendor, surface, required_consent, mode
         FROM marketing_integrations ORDER BY required_consent, display_name`,
    ),
    query<{ version: string; is_current: boolean; effective_from: Date }>(
      `SELECT version, is_current, effective_from FROM consent_policies ORDER BY effective_from DESC LIMIT 10`,
    ),
  ]);

  const categories = policy?.categories ?? {};
  const cat = (key: string, field: string) => categories[key]?.[field] ?? '';

  return (
    <>
      <PageHeader
        title="Consent & privacy"
        description="What visitors are asked, how long their answer stands, and what each answer permits."
      />
      <CrmFlash saved={params.saved} error={params.error} />

      {!policy && (
        <InlineMessage tone="danger" className="mb-5">
          No policy version is marked current. Until one is, the website treats every visitor as undecided and runs
          nothing optional. Publish a version below.
        </InlineMessage>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Decisions on record"
          value={totals.total}
          hint="One per browser that has answered. Not a visitor count."
        />
        <MetricCard
          label="Analytics allowed"
          value={totals.analyticsAllowed}
          compare={totals.total ? `of ${totals.total} decisions` : 'No decisions yet'}
        />
        <MetricCard
          label="Marketing allowed"
          value={totals.marketingAllowed}
          compare={totals.total ? `of ${totals.total} decisions` : 'No decisions yet'}
        />
        <MetricCard
          label="Refused everything optional"
          value={totals.rejectedAll}
          hint={`${totals.withdrawals} of these were a withdrawal of a previous permission.`}
        />
      </div>

      <InlineMessage tone="info" className="mb-6">
        These counts are decisions taken, not people. There is no denominator of &ldquo;everyone who saw the
        banner&rdquo;, because counting the visitors who refused would mean tracking the visitors who refused. The
        acceptance rate is therefore not reported.
      </InlineMessage>

      {/* --- what each answer permits ------------------------------------- */}
      <Panel className="mb-6 overflow-hidden">
        <PanelHeader
          title="What each permission covers"
          description="Read from the adapter registry, so this is the same mapping the enforcement uses."
        />
        <ul>
          {integrations.map((row) => (
            <li
              key={row.key}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 py-3"
              style={{ borderTop: '1px solid var(--rb-ad-line)' }}
            >
              <div className="min-w-0">
                <p className="text-ink text-[0.9rem] font-medium">{row.display_name}</p>
                <p className="text-subtle text-[0.82rem]">
                  {row.vendor} · {row.surface === 'both' ? 'browser and server' : row.surface}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Pill tone={row.required_consent === 'marketing' ? 'warning' : 'info'}>
                  needs {row.required_consent}
                </Pill>
                <Pill tone={row.mode === 'disabled' ? 'neutral' : row.mode === 'live' ? 'danger' : 'accent'}>
                  {row.mode}
                </Pill>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      {/* --- the wording -------------------------------------------------- */}
      <form action={saveConsentCopy} className="mb-6 space-y-5">
        <input type="hidden" name="version" value={policy?.version ?? ''} />
        <FormSection
          title={`Banner wording — version ${policy?.version ?? 'none'}`}
          description="Correcting the wording does not ask visitors again. A material change should be published as a new version instead."
          aside={policy ? <Pill tone="success">current</Pill> : null}
        >
          <FormGrid>
            <Field label="Heading (Bangla)" name="headline_bn">
              <input {...fieldProps('headline_bn')} className="ad-input" defaultValue={policy?.headlineBn ?? ''} />
            </Field>
            <Field label="Heading (English)" name="headline_en">
              <input {...fieldProps('headline_en')} className="ad-input" defaultValue={policy?.headlineEn ?? ''} />
            </Field>
          </FormGrid>
          <FormGrid>
            <Field label="Explanation (Bangla)" name="body_bn">
              <textarea {...fieldProps('body_bn')} className="ad-input" rows={4} defaultValue={policy?.bodyBn ?? ''} />
            </Field>
            <Field label="Explanation (English)" name="body_en">
              <textarea {...fieldProps('body_en')} className="ad-input" rows={4} defaultValue={policy?.bodyEn ?? ''} />
            </Field>
          </FormGrid>
          <FormGrid>
            <Field label="Privacy page" name="privacy_path" hint="A path on this site, such as /privacy.">
              <input {...fieldProps('privacy_path', { hint: true })} className="ad-input" defaultValue={policy?.privacyPath ?? '/privacy'} />
            </Field>
            <Field label="Cookie page" name="cookie_path" hint="A path on this site, such as /cookies.">
              <input {...fieldProps('cookie_path', { hint: true })} className="ad-input" defaultValue={policy?.cookiePath ?? '/cookies'} />
            </Field>
          </FormGrid>
        </FormSection>

        {(
          [
            ['necessary', 'strictly_necessary', 'Strictly necessary', 'Always on. Explain what it covers; it is not offered as a choice.'],
            ['analytics', 'analytics', 'Analytics', 'Default denied. Say plainly what is measured and what is not.'],
            ['marketing', 'marketing', 'Marketing', 'Default denied. Say what would be sent, and to whom.'],
          ] as const
        ).map(([prefix, key, title, description]) => (
          <FormSection key={key} title={title} description={description}>
            <FormGrid>
              <Field label="Title (Bangla)" name={`${prefix}_title_bn`}>
                <input {...fieldProps(`${prefix}_title_bn`)} className="ad-input" defaultValue={cat(key, 'title_bn')} />
              </Field>
              <Field label="Title (English)" name={`${prefix}_title_en`}>
                <input {...fieldProps(`${prefix}_title_en`)} className="ad-input" defaultValue={cat(key, 'title_en')} />
              </Field>
            </FormGrid>
            <FormGrid>
              <Field label="Explanation (Bangla)" name={`${prefix}_body_bn`}>
                <textarea {...fieldProps(`${prefix}_body_bn`)} className="ad-input" rows={3} defaultValue={cat(key, 'body_bn')} />
              </Field>
              <Field label="Explanation (English)" name={`${prefix}_body_en`}>
                <textarea {...fieldProps(`${prefix}_body_en`)} className="ad-input" rows={3} defaultValue={cat(key, 'body_en')} />
              </Field>
            </FormGrid>
          </FormSection>
        ))}

        <FormActions submitLabel="Save wording" />
      </form>

      {/* --- retention ---------------------------------------------------- */}
      <form action={saveConsentSettings} className="mb-6">
        <FormSection
          title="How long things last"
          description="Each value has a fixed maximum the database enforces, so a mistake here cannot quietly disable what it configures."
        >
          <FormGrid cols={3}>
            <Field label="Decision stands for (days)" name="consent_lifetime_days" hint="30–730. After this a visitor is asked again.">
              <input {...fieldProps('consent_lifetime_days', { hint: true })} type="number" min={30} max={730} className="ad-input" defaultValue={settings.consentLifetimeDays} />
            </Field>
            <Field label="Session timeout (minutes)" name="session_timeout_minutes" hint="5–240. Inactivity that ends a session.">
              <input {...fieldProps('session_timeout_minutes', { hint: true })} type="number" min={5} max={240} className="ad-input" defaultValue={settings.sessionTimeoutMinutes} />
            </Field>
            <Field label="Consent records kept (days)" name="record_retention_days" hint="90–2555.">
              <input {...fieldProps('record_retention_days', { hint: true })} type="number" min={90} max={2555} className="ad-input" defaultValue={settings.recordRetentionDays} />
            </Field>
            <Field label="Visitor identifiers kept (days)" name="visitor_retention_days" hint="7–800.">
              <input {...fieldProps('visitor_retention_days', { hint: true })} type="number" min={7} max={800} className="ad-input" defaultValue={settings.visitorRetentionDays} />
            </Field>
            <Field label="Sessions kept (days)" name="session_retention_days" hint="7–800.">
              <input {...fieldProps('session_retention_days', { hint: true })} type="number" min={7} max={800} className="ad-input" defaultValue={settings.sessionRetentionDays} />
            </Field>
            <Field label="Events kept (days)" name="event_retention_days" hint="7–800.">
              <input {...fieldProps('event_retention_days', { hint: true })} type="number" min={7} max={800} className="ad-input" defaultValue={settings.eventRetentionDays} />
            </Field>
            <Field label="Delivery records kept (days)" name="delivery_retention_days" hint="7–400.">
              <input {...fieldProps('delivery_retention_days', { hint: true })} type="number" min={7} max={400} className="ad-input" defaultValue={settings.deliveryRetentionDays} />
            </Field>
          </FormGrid>
          <InlineMessage tone="warning">
            Changing a retention figure does not delete anything by itself. Removal is done by the cleanup command,
            which previews what it would remove before it removes it.
          </InlineMessage>
        </FormSection>
        <FormActions submitLabel="Save retention settings" />
      </form>

      {/* --- versions ------------------------------------------------------ */}
      <form action={publishConsentVersion}>
        <FormSection
          title="Publish a new version"
          description="Use this when the disclosures change materially. Every existing decision becomes stale immediately, visitors are asked again, and nothing optional runs until they answer."
        >
          <FormGrid>
            <Field label="New version name" name="new_version" required hint="Short, no spaces — a date works well, such as 2027-01-10.">
              <input {...fieldProps('new_version', { hint: true, required: true })} className="ad-input" />
            </Field>
            <Field label="What changed (English)" name="change_summary_en">
              <input {...fieldProps('change_summary_en')} className="ad-input" />
            </Field>
            <Field label="What changed (Bangla)" name="change_summary_bn">
              <input {...fieldProps('change_summary_bn')} className="ad-input" />
            </Field>
          </FormGrid>
          <div>
            <p className="ad-label">Versions so far</p>
            <ul className="text-muted mt-1 space-y-1 text-[0.85rem]">
              {versions.map((row) => (
                <li key={row.version}>
                  <span className="text-ink font-medium">{row.version}</span>
                  {row.is_current ? ' · current' : ''}
                  {' · from '}
                  {row.effective_from.toISOString().slice(0, 10)}
                  {' · '}
                  {totals.byVersion.find((v) => v.version === row.version)?.decisions ?? 0} decisions in force
                </li>
              ))}
            </ul>
          </div>
        </FormSection>
        <FormActions submitLabel="Publish new version" />
      </form>

      <InlineMessage tone="info" className="mt-6">
        Enforcement is not configurable from this screen. The server checks permission on every optional read and
        write, independently of anything the browser sends, and there is no setting that turns that off.
      </InlineMessage>
    </>
  );
}
