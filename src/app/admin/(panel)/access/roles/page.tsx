import Link from 'next/link';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { LinkButton, PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { can } from '@/lib/access/session';
import { PERMISSIONS } from '@/lib/access/permissions';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

type RoleRow = {
  id: number;
  key: string;
  name: string;
  description: string;
  is_owner: boolean;
  is_system: boolean;
  grants: number;
  holders: number;
};

/**
 * GP-07.4 — roles.
 *
 * A role is a named set of permissions, and nothing else. It carries no implicit authority:
 * a role with no grants can sign in and do nothing, which is the deliberate default for a
 * newly created one.
 *
 * The owner role is the single exception and is shown as such: its authority is the
 * `is_owner` flag, protected by a database trigger, not a list of rows that could be
 * edited down to nothing.
 */
export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const identity = await requirePermission('roles.view');
  const flash = await searchParams;
  const manage = can(identity, 'roles.manage');

  const roles = await query<RoleRow>(
    `SELECT r.id, r.key, r.name, r.description, r.is_owner, r.is_system,
            COALESCE((SELECT COUNT(*)::int FROM admin_role_permissions rp WHERE rp.role_id = r.id), 0) AS grants,
            COALESCE((SELECT COUNT(*)::int FROM admins a WHERE a.role_id = r.id), 0)                   AS holders
       FROM admin_roles r
      ORDER BY r.is_owner DESC, r.sort_order, r.id`,
  );

  return (
    <>
      <PageHeader
        title="Roles and permissions"
        description="Each role is a set of permissions. Deny by default: nothing is granted that is not listed."
        meta={
          <>
            <Pill tone="info">{roles.length} roles</Pill>
            <Pill tone="info">{PERMISSIONS.length} permissions</Pill>
          </>
        }
        actions={manage ? <LinkButton href="/admin/access/roles/new">Add role</LinkButton> : undefined}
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

      <div className="grid gap-5 lg:grid-cols-2">
        {roles.map((role) => (
          <Panel key={role.id} padded>
            <PanelHeader
              title={role.name}
              description={role.description}
              actions={
                role.is_owner ? (
                  <Pill tone="success">Protected</Pill>
                ) : (
                  <Link href={`/admin/access/roles/${role.id}`} className="ad-btn ad-btn-ghost">
                    {manage ? 'Edit permissions' : 'View permissions'}
                  </Link>
                )
              }
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Pill tone={role.is_owner ? 'success' : role.grants === 0 ? 'warning' : 'info'}>
                {role.is_owner ? 'Every permission' : `${role.grants} permission${role.grants === 1 ? '' : 's'}`}
              </Pill>
              <Pill tone="neutral">
                {role.holders} administrator{role.holders === 1 ? '' : 's'}
              </Pill>
              {role.is_system ? <Pill tone="neutral">Preset</Pill> : null}
            </div>
            <p className="text-subtle mt-3 text-[0.82rem]">
              <code>{role.key}</code>
              {role.is_owner
                ? ' — holds every permission by definition. The database refuses to delete this role, to demote it while it is held, or to leave no active owner.'
                : role.is_system
                  ? ' — a shipped preset. It can be edited; the shipped grants are restored only by running the access sync with --reset.'
                  : ' — created here.'}
            </p>
          </Panel>
        ))}
      </div>

      {!manage ? (
        <InlineMessage tone="info" className="mt-5">
          You can see the roles, but not change them. That needs the &ldquo;Manage roles&rdquo; permission.
        </InlineMessage>
      ) : null}
    </>
  );
}
