import { requirePermission } from '@/lib/access/guard';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, FormActions, FormGrid, FormSection, fieldProps } from '@/components/admin/kit/form';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { deleteCampaignLink, saveCampaignLink } from '@/app/admin/marketing-actions';
import { query } from '@/lib/db';
import { publicSiteUrl } from '@/lib/site-url';

/**
 * GP-06.4 — campaign link generator.
 *
 * A link builder, and nothing more. Saving a row here does not create, fund or start an
 * advertising campaign anywhere; the page says so in two places because the word "campaign"
 * invites the opposite assumption.
 *
 * The destination is a path on this site, validated in the action. UTM values are restricted
 * to characters a URL carries without encoding tricks, and the finished link is assembled
 * with `URLSearchParams`, so a value containing a space or an ampersand is encoded rather
 * than becoming a second parameter.
 *
 * Nothing on this screen takes a person's name, email address, phone number or reference
 * code. A campaign link is published; anything put in it is published with it.
 */

type Row = {
  id: number;
  label: string;
  destination: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  preset: string;
  created_at: Date;
};

/** The eight presets GP-06 asks for. `youtube` is Google Ads with a video placement, not a separate pixel. */
const PRESETS: { value: string; label: string; source: string; medium: string; note: string }[] = [
  { value: 'facebook', label: 'Facebook', source: 'facebook', medium: 'paid_social', note: 'Paid placement on Facebook.' },
  { value: 'instagram', label: 'Instagram', source: 'instagram', medium: 'paid_social', note: 'Paid placement on Instagram.' },
  { value: 'google_ads', label: 'Google Ads', source: 'google', medium: 'cpc', note: 'Search or display. Google appends gclid itself.' },
  { value: 'youtube', label: 'YouTube', source: 'youtube', medium: 'video', note: 'A video placement bought through Google Ads.' },
  { value: 'organic_social', label: 'Organic social', source: 'facebook', medium: 'social', note: 'An unpaid post or profile link.' },
  { value: 'email', label: 'Email', source: 'newsletter', medium: 'email', note: 'A link in an email you send.' },
  { value: 'referral', label: 'Referral', source: 'partner', medium: 'referral', note: 'A link on somebody else’s site.' },
  { value: 'custom', label: 'Custom', source: '', medium: '', note: 'Fill the fields yourself.' },
];

function buildLink(origin: string, row: Row): string {
  const params = new URLSearchParams();
  for (const [key, value] of [
    ['utm_source', row.utm_source],
    ['utm_medium', row.utm_medium],
    ['utm_campaign', row.utm_campaign],
    ['utm_content', row.utm_content],
    ['utm_term', row.utm_term],
  ] as const) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return `${origin}${row.destination}${qs ? `?${qs}` : ''}`;
}

export default async function CampaignLinksPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requirePermission('marketing.links');
  const params = await searchParams;
  // No origin configured locally: the link is shown as a path, rather than invented against a
  // hostname this installation does not actually answer on.
  const origin = publicSiteUrl()?.origin.replace(/\/$/, '') ?? '';
  const rows = await query<Row>(
    `SELECT id, label, destination, utm_source, utm_medium, utm_campaign, utm_content, utm_term, preset, created_at
       FROM campaign_links ORDER BY created_at DESC LIMIT 100`,
  );

  return (
    <>
      <PageHeader
        title="Campaign link generator"
        description="Builds a tagged link to a page on this site, so a visit from it is attributed to the right source."
      />
      <CrmFlash saved={params.saved} error={params.error} />

      <InlineMessage tone="warning" className="mb-5">
        A link saved here is text. It does not create an advertising campaign, book any
        placement or spend any money. Nothing is sent to Facebook, Google or any other platform
        from this screen.
      </InlineMessage>

      <Panel padded className="mb-6">
        <PanelHeader
          title="Build a link"
          description="Source and medium are required. Keep values short and lower case so two spellings of one campaign do not split its report."
        />
        <form action={saveCampaignLink} className="mt-4">
          <FormSection title="Where it points" description="A path on this site. Absolute URLs are refused.">
            <FormGrid>
              <Field label="Label" name="label" required hint="For finding it again, e.g. “December thesis push — FB”.">
                <input {...fieldProps('label', { hint: true, required: true })} className="ad-input" maxLength={120} />
              </Field>
              <Field label="Destination path" name="destination" required hint="Starts with “/”, e.g. /services or /en/contact.">
                <input
                  {...fieldProps('destination', { hint: true, required: true })}
                  className="ad-input"
                  defaultValue="/"
                  maxLength={300}
                  pattern="/[^:]*"
                />
              </Field>
            </FormGrid>
          </FormSection>

          <FormSection
            title="Campaign parameters"
            description="These are the five UTM fields the website already reads on arrival."
          >
            <FormGrid cols={3}>
              <Field label="Preset" name="preset" hint="A starting point. The fields below still decide what is saved.">
                <select {...fieldProps('preset', { hint: true })} className="ad-input" defaultValue="custom">
                  {PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Source" name="utm_source" required hint="Where the visit comes from, e.g. facebook.">
                <input {...fieldProps('utm_source', { hint: true, required: true })} className="ad-input" maxLength={150} />
              </Field>
              <Field label="Medium" name="utm_medium" required hint="The kind of placement, e.g. paid_social or cpc.">
                <input {...fieldProps('utm_medium', { hint: true, required: true })} className="ad-input" maxLength={150} />
              </Field>
              <Field label="Campaign" name="utm_campaign" optionalNote hint="The push this link belongs to.">
                <input {...fieldProps('utm_campaign', { hint: true })} className="ad-input" maxLength={150} />
              </Field>
              <Field label="Content" name="utm_content" optionalNote hint="Which creative or variant.">
                <input {...fieldProps('utm_content', { hint: true })} className="ad-input" maxLength={150} />
              </Field>
              <Field label="Term" name="utm_term" optionalNote hint="Keyword, for search placements.">
                <input {...fieldProps('utm_term', { hint: true })} className="ad-input" maxLength={150} />
              </Field>
            </FormGrid>
          </FormSection>

          <FormActions submitLabel="Save link" />
        </form>

        <div className="border-line mt-5 border-t pt-4">
          <h3 className="text-heading text-[0.92rem] font-semibold">Preset conventions</h3>
          <ul className="text-subtle mt-2 space-y-1 text-[0.84rem]">
            {PRESETS.filter((p) => p.value !== 'custom').map((p) => (
              <li key={p.value}>
                <span className="text-ink font-semibold">{p.label}</span> — source{' '}
                <code className="font-mono">{p.source}</code>, medium <code className="font-mono">{p.medium}</code>. {p.note}
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader title="Saved links" description="Copy one into the placement that needs it." />
        {rows.length === 0 ? (
          <p className="text-subtle px-5 py-6 text-[0.88rem]">No links saved yet.</p>
        ) : (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="px-5 py-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-heading font-semibold">{row.label}</span>
                  <Pill tone="neutral">{PRESETS.find((p) => p.value === row.preset)?.label ?? row.preset}</Pill>
                </div>
                <p className="text-ink mt-1.5 font-mono text-[0.8rem] break-all">{buildLink(origin, row)}</p>
                <form action={deleteCampaignLink} className="mt-2">
                  <input type="hidden" name="id" value={row.id} />
                  <button type="submit" className="text-danger text-[0.82rem] underline underline-offset-2">
                    Remove this link
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        {origin
          ? `The origin above comes from SITE_URL (${origin}). Check it matches the address visitors use before publishing a link.`
          : 'SITE_URL is not set in this environment, so the links are shown as paths. Prefix them with your public origin before publishing.'}{' '} A tagged visit is recorded against the
        campaign whether or not the visitor permits analytics — the lead keeps its campaign fields
        either way; only the session-level report needs consent.
      </InlineMessage>
    </>
  );
}
