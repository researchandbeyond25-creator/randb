import { requirePermission } from '@/lib/access/guard';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { Pill } from '@/components/admin/kit/status';
import type { Tone } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { recentEvents, trackingCoverage } from '@/lib/analytics/metrics';
import { EVENTS } from '@/lib/analytics/events';
import { consentSettings, consentTotals, currentPolicy } from '@/lib/consent/store';
import { checkConfiguration, listIntegrations } from '@/lib/marketing/registry';
import { deliverySummary, liveDeliveryPermitted } from '@/lib/marketing/transport';

/**
 * GP-06.4 — tracking diagnostics.
 *
 * For answering "is this working, and what is it doing?" without exposing anything it should
 * not. There are no visitor identifiers on this page, no session identifiers, no customer
 * names, no reference codes, no credentials and no raw payloads: an event row shows its name,
 * its path, its campaign and whether a visitor was attached, which is enough to tell a working
 * pipeline from a broken one and not enough to identify anybody.
 *
 * Delivery rows report what this system recorded. Nothing here is evidence that Meta or Google
 * accepted anything, and the transport column says which transport actually ran.
 */

const STATUS_TONE: Record<string, Tone> = {
  accepted: 'success',
  pending: 'info',
  failed: 'danger',
  skipped: 'warning',
  disabled: 'neutral',
};

export default async function DiagnosticsPage() {
  await requirePermission('marketing.view');

  const [coverage, events, consent, policy, settings, integrations, deliveries] = await Promise.all([
    trackingCoverage(),
    recentEvents(25),
    consentTotals(),
    currentPolicy(),
    consentSettings(),
    listIntegrations(),
    deliverySummary(),
  ]);
  const guardOpen = liveDeliveryPermitted();
  const liveDestinations = integrations.filter((i) => i.mode === 'live');

  return (
    <>
      <PageHeader
        title="Tracking diagnostics"
        description="What the collection pipeline has actually recorded, and what is switched on behind it."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Consent decisions in force" value={consent.total} hint="Decisions, not people. One browser that has never been asked has none." />
        <MetricCard label="Analytics permitted" value={consent.analyticsAllowed} hint="Of the decisions in force." />
        <MetricCard label="Marketing permitted" value={consent.marketingAllowed} hint="Of the decisions in force." />
        <MetricCard label="Withdrawals recorded" value={consent.withdrawals} hint="A decision whose outcome was that nothing optional is permitted." />
        <MetricCard label="Visitors (not withdrawn)" value={coverage.visitors} hint="Pseudonymous records that exist only because analytics was permitted." />
        <MetricCard label="Sessions" value={coverage.sessions} />
        <MetricCard label="Events" value={coverage.events} />
        <MetricCard
          label="Consent acceptance rate"
          value={null}
          unavailableReason="Not measured"
          hint="Calculating it would require counting visitors who refused. Refusing visitors are not counted."
        />
      </div>

      <Panel padded className="mb-6">
        <PanelHeader title="Consent policy in force" description="The version each decision is recorded against." />
        {policy ? (
          <dl className="mt-3 grid gap-3 text-[0.88rem] sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <dt className="text-subtle">Version</dt>
              <dd className="text-heading font-semibold">{policy.version}</dd>
            </div>
            <div>
              <dt className="text-subtle">A decision stands for</dt>
              <dd className="text-heading font-semibold">{settings.consentLifetimeDays} days</dd>
            </div>
            <div>
              <dt className="text-subtle">Session inactivity timeout</dt>
              <dd className="text-heading font-semibold">{settings.sessionTimeoutMinutes} minutes</dd>
            </div>
            <div>
              <dt className="text-subtle">Decisions by version</dt>
              <dd className="text-heading font-semibold">
                {consent.byVersion.length === 0
                  ? '—'
                  : consent.byVersion.map((v) => `${v.version}: ${v.decisions}`).join(', ')}
              </dd>
            </div>
          </dl>
        ) : (
          <InlineMessage tone="danger" className="mt-3">
            No policy version is current. Every visitor is treated as undecided and nothing optional runs.
          </InlineMessage>
        )}
      </Panel>

      <Panel padded className="mb-6">
        <PanelHeader
          title="Destinations"
          description="What a local check found. A local check never contacts the vendor."
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[0.86rem]">
            <thead>
              <tr className="text-subtle text-left">
                <th className="py-2 pr-4 font-semibold">Destination</th>
                <th className="py-2 pr-4 font-semibold">Mode</th>
                <th className="py-2 pr-4 font-semibold">Needs</th>
                <th className="py-2 pr-4 font-semibold">Local check</th>
                <th className="py-2 font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody>
              {integrations.map((integration) => {
                const check = checkConfiguration(integration);
                return (
                  <tr key={integration.key} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <td className="text-ink py-2 pr-4">{integration.displayName}</td>
                    <td className="py-2 pr-4">
                      <Pill tone={integration.mode === 'disabled' ? 'neutral' : integration.mode === 'test' ? 'info' : 'warning'}>
                        {integration.mode}
                      </Pill>
                    </td>
                    <td className="py-2 pr-4">{integration.requiredConsent}</td>
                    <td className="py-2 pr-4">{check.status}</td>
                    <td className="text-subtle py-2">{check.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <InlineMessage tone={guardOpen || liveDestinations.length ? 'warning' : 'success'} className="mt-4">
          {liveDestinations.length === 0
            ? 'No destination is live. '
            : `${liveDestinations.length} destination(s) are set to live. `}
          {guardOpen
            ? 'The environment guard is open, so a live destination would transmit.'
            : 'The environment guard is closed, so nothing is transmitted to any platform from this environment.'}
        </InlineMessage>
      </Panel>

      <Panel padded className="mb-6">
        <PanelHeader
          title="Delivery records"
          description="One row per destination and outcome. These describe this system’s own attempts, not a platform’s acknowledgement."
        />
        {deliveries.length === 0 ? (
          <p className="text-subtle mt-3 text-[0.88rem]">
            Nothing has been queued for delivery. With every destination disabled, that is the expected state.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[0.86rem]">
              <thead>
                <tr className="text-subtle text-left">
                  <th className="py-2 pr-4 font-semibold">Destination</th>
                  <th className="py-2 pr-4 font-semibold">Outcome</th>
                  <th className="py-2 pr-4 font-semibold">Transport</th>
                  <th className="py-2 pr-4 text-right font-semibold">Records</th>
                  <th className="py-2 text-right font-semibold">Attempts</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((row) => (
                  <tr key={`${row.destination}|${row.status}|${row.transport}`} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <td className="text-ink py-2 pr-4">{row.destination}</td>
                    <td className="py-2 pr-4">
                      <Pill tone={STATUS_TONE[row.status] ?? 'neutral'}>{row.status}</Pill>
                    </td>
                    <td className="py-2 pr-4">{row.transport}</td>
                    <td className="py-2 pr-4 text-right">{row.n}</td>
                    <td className="py-2 text-right">{row.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel padded className="mb-6">
        <PanelHeader
          title="Recent events"
          description="The last 25 recorded events. No visitor or session identifier is shown."
        />
        {events.length === 0 ? (
          <p className="text-subtle mt-3 text-[0.88rem]">No events recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[0.86rem]">
              <thead>
                <tr className="text-subtle text-left">
                  <th className="py-2 pr-4 font-semibold">When</th>
                  <th className="py-2 pr-4 font-semibold">Event</th>
                  <th className="py-2 pr-4 font-semibold">Path</th>
                  <th className="py-2 pr-4 font-semibold">Campaign</th>
                  <th className="py-2 font-semibold">Visitor attached</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event, index) => (
                  <tr key={`${event.occurred_at.toISOString()}-${index}`} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                    <td className="text-subtle py-2 pr-4 whitespace-nowrap">
                      {event.occurred_at.toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}
                    </td>
                    <td className="text-ink py-2 pr-4 font-mono text-[0.8rem]">{event.name}</td>
                    <td className="py-2 pr-4 font-mono text-[0.8rem]">{event.path || '—'}</td>
                    <td className="py-2 pr-4">{event.utm_campaign || '—'}</td>
                    <td className="py-2">{event.has_visitor ? 'yes' : 'no'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel padded>
        <PanelHeader
          title="Event registry"
          description="The only names the collection endpoint accepts, and what each one actually means."
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[0.86rem]">
            <thead>
              <tr className="text-subtle text-left">
                <th className="py-2 pr-4 font-semibold">Name</th>
                <th className="py-2 pr-4 font-semibold">Needs</th>
                <th className="py-2 pr-4 font-semibold">Source</th>
                <th className="py-2 font-semibold">What it means</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(EVENTS).map(([name, event]) => (
                <tr key={name} style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
                  <td className="text-ink py-2 pr-4 font-mono text-[0.8rem]">{name}</td>
                  <td className="py-2 pr-4">{event.requiredConsent}</td>
                  <td className="py-2 pr-4">
                    <Pill tone={event.authoritative ? 'accent' : 'neutral'}>
                      {event.authoritative ? 'server only' : 'browser'}
                    </Pill>
                  </td>
                  <td className="text-subtle py-2">{event.means}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <InlineMessage tone="info" className="mt-6">
        Events marked &ldquo;server only&rdquo; are refused if a browser claims them: a lead, a
        qualification and a conversion are recorded by the server that performed them, so a
        forged request cannot invent one.
      </InlineMessage>
    </>
  );
}
