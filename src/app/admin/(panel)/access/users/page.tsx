import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { ReportTable } from '@/components/admin/kit/ReportTable';
import { requirePermission } from '@/lib/access/guard';
import { can } from '@/lib/access/session';
import { LEAD_SCOPES, leadScopeLabel } from '@/lib/access/permissions';
import {
  disableAdministrator,
  reactivateAdministrator,
  revokeAdministratorSessions,
  setAdministratorPassword,
  setAdministratorRole,
  setAdministratorScope,
} from '@/app/admin/access-actions';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Row = {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  role_id: number | null;
  role_key: string | null;
  role_name: string | null;
  is_owner: boolean | null;
  lead_scope: string;
  last_login_at: string | null;
  disabled_reason: string;
  grants: number;
};

/**
 * GP-07.4 — administrators.
 *
 * The screen is read-only for anyone holding only `admins.view`; the forms render only
 * for `admins.manage`. That is a convenience, not the control: every action re-checks the
 * permission server-side, and a form posted by someone who lacks it is refused there.
 */
export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('admins.view');
  const flash = await searchParams;
  const manage = can(identity, 'admins.manage');

  const [admins, roles] = await Promise.all([
    query<Row>(
      `SELECT a.id, a.name, a.email, a.is_active, a.role_id, a.lead_scope, a.last_login_at,
              COALESCE(a.disabled_reason, '') AS disabled_reason,
              r.key AS role_key, r.name AS role_name, r.is_owner AS is_owner,
              COALESCE((SELECT COUNT(*)::int FROM admin_role_permissions rp WHERE rp.role_id = a.role_id), 0) AS grants
         FROM admins a
         LEFT JOIN admin_roles r ON r.id = a.role_id
        ORDER BY r.is_owner DESC NULLS LAST, a.is_active DESC, a.id`,
    ),
    query<{ key: string; name: string; is_owner: boolean }>(
      'SELECT key, name, is_owner FROM admin_roles ORDER BY sort_order, id',
    ),
  ]);

  const owners = admins.filter((a) => a.is_owner && a.is_active).length;
  const assignableRoles = roles.filter((role) => !role.is_owner || identity.isOwner);

  return (
    <>
      <PageHeader
        title="Administrators"
        description="Who can sign in, what each account may do, and the state of its sessions."
        meta={
          <>
            <Pill tone="info">{admins.filter((a) => a.is_active).length} active</Pill>
            <Pill tone={owners > 1 ? 'success' : 'warning'}>
              {owners} active owner{owners === 1 ? '' : 's'}
            </Pill>
          </>
        }
        actions={manage ? <LinkButton href="/admin/access/users/new">Add administrator</LinkButton> : undefined}
      />

      {flash.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {flash.error}
        </InlineMessage>
      ) : flash.saved ? (
        <InlineMessage tone="success" className="mb-5">
          {flash.saved}
        </InlineMessage>
      ) : null}

      {owners <= 1 ? (
        <InlineMessage tone="warning">
          There is one active owner. The database refuses to disable, delete or demote the last one, so this account
          cannot be locked out — but a second owner is the only protection against losing access to the one machine
          that holds it.
        </InlineMessage>
      ) : null}

      <Panel className="overflow-hidden">
        <div className="p-5 pb-0">
          <PanelHeader
            title="Accounts"
            description="A role decides what an account may do. The lead scope decides which leads it may read, which is a separate question from its permissions."
          />
        </div>
        <div className="mt-4">
          <ReportTable
            caption="Administrator accounts"
            rows={admins}
            rowKey={(row) => String(row.id)}
            empty={{ title: 'No administrators', hint: 'This cannot happen while you are signed in.' }}
            columns={[
              {
                key: 'name',
                header: 'Account',
                cell: (row) => (
                  <>
                    <span className="text-ink font-medium">{row.name}</span>
                    <span className="text-subtle block text-[0.8rem]" data-customer="email">
                      {row.email}
                    </span>
                  </>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                cell: (row) =>
                  row.is_owner ? (
                    <Pill tone="success">Owner</Pill>
                  ) : row.role_name ? (
                    <>
                      <span>{row.role_name}</span>
                      <span className="text-subtle block text-[0.8rem]">{row.grants} permissions</span>
                    </>
                  ) : (
                    <Pill tone="danger">No role</Pill>
                  ),
              },
              { key: 'scope', header: 'Lead reach', cell: (row) => leadScopeLabel(row.lead_scope) },
              {
                key: 'state',
                header: 'State',
                cell: (row) =>
                  row.is_active ? (
                    <Pill tone="info">Active</Pill>
                  ) : (
                    <>
                      <Pill tone="neutral">Disabled</Pill>
                      {row.disabled_reason ? (
                        <span className="text-subtle block text-[0.8rem]">{row.disabled_reason}</span>
                      ) : null}
                    </>
                  ),
              },
              {
                key: 'last_login',
                header: 'Last signed in',
                cell: (row) =>
                  row.last_login_at ? (
                    new Date(row.last_login_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })
                  ) : (
                    <span className="text-subtle">Never</span>
                  ),
              },
            ]}
          />
        </div>
      </Panel>

      {manage ? (
        <div className="mt-5 space-y-5">
          {admins.map((row) => (
            <Panel key={row.id} padded>
              <PanelHeader
                title={row.name}
                description={
                  row.is_owner
                    ? 'An owner holds every permission. Their role and password cannot be changed from this screen.'
                    : 'Changing a role or a password signs this account out of every device.'
                }
              />

              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                <form action={setAdministratorRole} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <label className="min-w-[12rem] flex-1">
                    <span className="text-muted block text-[0.82rem] font-medium">Role</span>
                    <select
                      name="role_key"
                      defaultValue={row.role_key ?? ''}
                      className="ad-input mt-1 w-full"
                      disabled={row.id === identity.id || (row.is_owner === true && !identity.isOwner)}
                    >
                      <option value="">Choose a role</option>
                      {assignableRoles.map((role) => (
                        <option key={role.key} value={role.key}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="ad-btn"
                    disabled={row.id === identity.id || (row.is_owner === true && !identity.isOwner)}
                  >
                    Set role
                  </button>
                </form>

                <form action={setAdministratorScope} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <label className="min-w-[12rem] flex-1">
                    <span className="text-muted block text-[0.82rem] font-medium">Lead reach</span>
                    <select name="lead_scope" defaultValue={row.lead_scope} className="ad-input mt-1 w-full">
                      {LEAD_SCOPES.map((scope) => (
                        <option key={scope.key} value={scope.key}>
                          {scope.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" className="ad-btn">
                    Set reach
                  </button>
                </form>

                {row.is_owner ? null : (
                  <form action={setAdministratorPassword} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={row.id} />
                    <label className="min-w-[10rem] flex-1">
                      <span className="text-muted block text-[0.82rem] font-medium">New password</span>
                      <input
                        type="password"
                        name="password"
                        minLength={12}
                        autoComplete="new-password"
                        className="ad-input mt-1 w-full"
                      />
                    </label>
                    <label className="min-w-[10rem] flex-1">
                      <span className="text-muted block text-[0.82rem] font-medium">Repeat</span>
                      <input
                        type="password"
                        name="confirm"
                        minLength={12}
                        autoComplete="new-password"
                        className="ad-input mt-1 w-full"
                      />
                    </label>
                    <button type="submit" className="ad-btn">
                      Replace password
                    </button>
                  </form>
                )}

                <div className="flex flex-wrap items-end gap-2">
                  <form action={revokeAdministratorSessions}>
                    <input type="hidden" name="id" value={row.id} />
                    <button type="submit" className="ad-btn ad-btn-ghost">
                      Sign out everywhere
                    </button>
                  </form>
                  {row.is_active ? (
                    <form action={disableAdministrator} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={row.id} />
                      <input
                        type="text"
                        name="reason"
                        maxLength={200}
                        placeholder="Reason (recorded)"
                        className="ad-input"
                      />
                      <button
                        type="submit"
                        className="ad-btn ad-btn-danger"
                        disabled={row.id === identity.id || (row.is_owner === true && owners <= 1)}
                      >
                        Disable
                      </button>
                    </form>
                  ) : (
                    <form action={reactivateAdministrator}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className="ad-btn">
                        Reactivate
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <InlineMessage tone="info" className="mt-5">
          You can see who has access, but not change it. That needs the &ldquo;Manage administrators&rdquo; permission.
        </InlineMessage>
      )}
    </>
  );
}
