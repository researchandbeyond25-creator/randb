import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { securityChecks, type CheckState } from '@/lib/security/diagnostics';

export const dynamic = 'force-dynamic';

const TONE: Record<CheckState, 'success' | 'info' | 'danger' | 'neutral' | 'warning'> = {
  verified: 'success',
  configured: 'info',
  missing: 'danger',
  production: 'neutral',
  deferred: 'warning',
};

const LABEL: Record<CheckState, string> = {
  verified: 'Verified here',
  configured: 'Configured, unverified',
  missing: 'Missing',
  production: 'Production only',
  deferred: 'Deferred',
};

const MEANING: Record<CheckState, string> = {
  verified: 'Checked against this process or this database, now.',
  configured: 'The setting is present and well-formed, but its effect has not been observed.',
  missing: 'Absent, and something depends on it.',
  production: 'Only answerable in production, which this is not.',
  deferred: 'Deliberately out of scope for this release.',
};

/**
 * GP-07.5 — security diagnostics.
 *
 * Deliberately not a score and not a traffic light. Each check says which of five states it
 * is in, and the states are what make the page honest: most of what matters about a
 * production deployment cannot be checked from a development process, and a page that
 * rendered those as green would be worse than no page.
 */
export default async function SecurityDiagnosticsPage() {
  await requirePermission('security.view');
  const checks = await securityChecks();

  const counts = checks.reduce<Record<CheckState, number>>(
    (acc, check) => ({ ...acc, [check.state]: (acc[check.state] ?? 0) + 1 }),
    { verified: 0, configured: 0, missing: 0, production: 0, deferred: 0 },
  );
  const groups = [...new Set(checks.map((check) => check.group))];

  return (
    <>
      <PageHeader
        title="Security diagnostics"
        description="What is actually true about this installation, in the state each fact is genuinely in."
        meta={
          <>
            <Pill tone="success">{counts.verified} verified</Pill>
            <Pill tone="info">{counts.configured} unverified</Pill>
            {counts.missing > 0 ? <Pill tone="danger">{counts.missing} missing</Pill> : null}
            <Pill tone="neutral">{counts.production} production only</Pill>
          </>
        }
        actions={<LinkButton href="/admin/security/audit">Audit log</LinkButton>}
      />

      <InlineMessage tone="warning">
        Nothing on this page describes the production site. This process has only been connected to the local database
        and has contacted no production service. A green row means the check passed here, not there.
      </InlineMessage>

      <Panel padded className="mb-5">
        <PanelHeader title="What each state means" description="So a row cannot be read as more than it says." />
        <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {(Object.keys(MEANING) as CheckState[]).map((state) => (
            <div key={state} className="flex items-start gap-2.5">
              <dt className="shrink-0">
                <Pill tone={TONE[state]}>{LABEL[state]}</Pill>
              </dt>
              <dd className="text-muted text-[0.84rem]">{MEANING[state]}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <div className="space-y-5">
        {groups.map((group) => (
          <Panel key={group} padded>
            <PanelHeader title={group} />
            <ul className="mt-3 space-y-3">
              {checks
                .filter((check) => check.group === group)
                .map((check) => (
                  <li
                    key={check.key}
                    className="rounded-[10px] border p-3.5"
                    style={{ borderColor: 'var(--rb-ad-line)' }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={TONE[check.state]}>{LABEL[check.state]}</Pill>
                      <span className="text-ink text-[0.95rem] font-medium">{check.title}</span>
                    </div>
                    <p className="text-muted mt-1.5 text-[0.86rem] leading-relaxed">{check.detail}</p>
                  </li>
                ))}
            </ul>
          </Panel>
        ))}
      </div>

      <Panel padded className="mt-5">
        <PanelHeader
          title="Before release"
          description="Checks that only the deployed site can answer, and one that nothing here can clear."
        />
        <ul className="text-muted mt-3 space-y-2 text-[0.88rem] leading-relaxed">
          <li>
            <strong className="text-ink">Credential rotation is a release blocker.</strong> Credentials for this
            project were handled outside the repository in earlier batches and must be treated as exposed until each
            one is rotated and the replacement verified. No batch has been authorized to rotate them, and no scan
            clears it.
          </li>
          <li>
            <strong className="text-ink">Run the production preflight on the server.</strong>{' '}
            <code>npm run cloud:preflight</code> checks the database target, TLS and CA, session secret, secure
            cookies, trusted ingress, storage, SMTP, marketing guards and the site URL against the real environment.
          </li>
          <li>
            <strong className="text-ink">Observe the real response headers.</strong> The policy here is set by{' '}
            <code>src/proxy.ts</code> at request time; confirm it arrives intact through the production proxy rather
            than assuming it does.
          </li>
          <li>
            <strong className="text-ink">No scheduler runs the retention policies.</strong> They are applied only when
            somebody runs the retention script, and this release does not claim otherwise.
          </li>
        </ul>
      </Panel>
    </>
  );
}
