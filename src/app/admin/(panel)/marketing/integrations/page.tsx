import { requirePermission } from '@/lib/access/guard';
import CrmFlash from '@/components/admin/crm/CrmFlash';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, FormGrid } from '@/components/admin/kit/form';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import type { Tone } from '@/components/admin/kit/status';
import { checkIntegration, saveIntegration } from '@/app/admin/marketing-actions';
import {
  checkConfiguration,
  credentialPresence,
  ID_SHAPES,
  listIntegrations,
  type Integration,
} from '@/lib/marketing/registry';
import { liveDeliveryPermitted } from '@/lib/marketing/transport';

/**
 * GP-06.3 — advertising and analytics integration settings.
 *
 * Every destination ships disabled. This screen can set a destination to **disabled** or
 * **test**; it cannot set one live, because switching a destination live is a production
 * activation step with its own checklist, not a dropdown on a local admin page.
 *
 * Credentials are never stored here and never shown here. A server-side destination names
 * the **environment variable** that holds its token, and this page reports only whether that
 * variable is present, with a masked hint. There is no field for a token, no field for a
 * script, and no field that is rendered as markup.
 */

const MODE_TONE: Record<string, Tone> = { disabled: 'neutral', test: 'info', live: 'warning' };
const CHECK_TONE: Record<string, Tone> = { ok: 'success', incomplete: 'warning', invalid: 'danger', disabled: 'neutral' };

const SURFACE_NOTE: Record<Integration['surface'], string> = {
  browser: 'Loads in the visitor’s browser, only once the required permission exists.',
  server: 'Sends from this server. Nothing is loaded in the visitor’s browser.',
  both: 'Has a browser part and a server part.',
};

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('marketing.integrations');
  const params = await searchParams;
  const integrations = await listIntegrations();
  const guardOpen = liveDeliveryPermitted();

  return (
    <>
      <PageHeader
        title="Tracking integrations"
        description="Adapters for Meta and Google. All of them are off until somebody turns one on deliberately."
      />
      <CrmFlash saved={params.saved} error={params.error} />

      <InlineMessage tone={guardOpen ? 'warning' : 'success'} className="mb-5">
        {guardOpen
          ? 'The environment guard is open: this environment would permit live delivery for a destination set to live. No destination can be set live from this screen.'
          : 'The environment guard is closed. Even a destination set to live in the database would deliver nothing from here — delivery requires the production environment and an explicit opt-in variable.'}
      </InlineMessage>

      <div className="space-y-4">
        {integrations.map((integration) => {
          const credential = credentialPresence(integration);
          const check = checkConfiguration(integration);
          const shape = ID_SHAPES[integration.key];
          const events = Object.entries(integration.eventMap);
          return (
            <Panel key={integration.key} padded>
              <PanelHeader
                title={integration.displayName}
                description={`${integration.vendor} · ${SURFACE_NOTE[integration.surface]}`}
                actions={
                  <span className="flex flex-wrap items-center gap-2">
                    <Pill tone={MODE_TONE[integration.mode] ?? 'neutral'}>{integration.mode}</Pill>
                    <Pill tone="neutral">needs {integration.requiredConsent} permission</Pill>
                    <Pill tone={CHECK_TONE[check.status] ?? 'neutral'}>{check.status}</Pill>
                  </span>
                }
              />

              <p className="text-subtle mt-3 text-[0.86rem]">{check.detail}</p>

              <form action={saveIntegration} className="mt-4">
                <input type="hidden" name="key" value={integration.key} />
                <FormGrid cols={3}>
                  <Field
                    label="Mode"
                    name={`mode_${integration.key}`}
                    hint="Test runs every check and builds the request without sending it. Live is set during production activation, not here."
                  >
                    <select name="mode" className="ad-input" defaultValue={integration.mode === 'live' ? 'test' : integration.mode}>
                      <option value="disabled">Disabled</option>
                      <option value="test">Test (builds the request, sends nothing)</option>
                    </select>
                  </Field>
                  <Field
                    label="Public identifier"
                    name={`public_id_${integration.key}`}
                    optionalNote
                    hint={shape ? `Expected: ${shape.describe}.` : 'This destination has no public identifier.'}
                  >
                    <input
                      name="public_id"
                      className="ad-input"
                      defaultValue={integration.publicId}
                      maxLength={64}
                      disabled={!shape}
                      placeholder={shape ? '' : 'not applicable'}
                    />
                  </Field>
                  <Field
                    label="Credential variable name"
                    name={`credential_env_${integration.key}`}
                    optionalNote
                    hint="The NAME of a server environment variable, in capitals. Never the token itself."
                  >
                    <input name="credential_env" className="ad-input" defaultValue={integration.credentialEnv} maxLength={64} />
                  </Field>
                </FormGrid>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="submit" className="btn-primary">
                    Save
                  </button>
                  <span className="text-subtle text-[0.84rem]">
                    Credential:{' '}
                    {credential.required ? (
                      <span className={credential.present ? 'text-signal' : 'text-danger'}>{credential.hint}</span>
                    ) : (
                      'not required by this destination'
                    )}
                  </span>
                </div>
              </form>

              <form action={checkIntegration} className="mt-2">
                <input type="hidden" name="key" value={integration.key} />
                <button type="submit" className="text-ink text-[0.84rem] underline underline-offset-2">
                  Run the local configuration check
                </button>
              </form>

              {integration.lastCheckedAt ? (
                <p className="text-subtle mt-2 text-[0.82rem]">
                  Last local check {new Date(integration.lastCheckedAt).toLocaleString('en-GB')} —{' '}
                  {integration.lastCheckStatus}. {integration.lastCheckDetail}
                </p>
              ) : (
                <p className="text-subtle mt-2 text-[0.82rem]">No local check has been run for this destination.</p>
              )}

              {events.length > 0 ? (
                <div className="border-line mt-4 border-t pt-3">
                  <h4 className="text-heading text-[0.88rem] font-semibold">Event mapping</h4>
                  <ul className="text-subtle mt-1.5 space-y-0.5 text-[0.82rem]">
                    {events.map(([ours, theirs]) => (
                      <li key={ours}>
                        <code className="font-mono">{ours}</code> → <code className="font-mono">{theirs}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      <Panel padded className="mt-6">
        <PanelHeader title="What is deliberately absent" description="So the gaps are not read as oversights." />
        <ul className="text-subtle mt-3 space-y-1.5 text-[0.86rem]">
          <li>
            <span className="text-ink font-semibold">No token field.</span> Tokens live in the server
            environment. Nothing on this page accepts, displays or logs one.
          </li>
          <li>
            <span className="text-ink font-semibold">No custom tag or script field.</span> There is no
            way to inject HTML or JavaScript into the public site from the admin panel.
          </li>
          <li>
            <span className="text-ink font-semibold">No separate YouTube pixel.</span> YouTube
            placements are bought through Google Ads and attributed through it; inventing a second
            tracker for them would measure nothing.
          </li>
          <li>
            <span className="text-ink font-semibold">No advanced matching or enhanced conversions.</span>{' '}
            Those involve customer identifiers. They are not implemented and are deferred to a
            separate privacy review.
          </li>
          <li>
            <span className="text-ink font-semibold">No purchase or revenue mapping.</span> A qualified
            or converted lead is not a payment, and is never sent as one.
          </li>
        </ul>
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        A local check validates the identifier&rsquo;s shape and whether the named environment
        variable exists. It does not contact Meta or Google, so it cannot confirm that either
        platform accepts the configuration, and it never reports that it has.
      </InlineMessage>
    </>
  );
}
