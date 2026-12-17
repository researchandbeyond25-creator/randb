import { notFound } from 'next/navigation';
import { deleteRole, saveRolePermissions } from '@/app/admin/access-actions';
import { FormActions } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Pill } from '@/components/admin/kit/status';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { requireAnyPermission } from '@/lib/access/guard';
import { can } from '@/lib/access/session';
import { PERMISSIONS, PERMISSION_GROUPS, ROLE_PRESETS } from '@/lib/access/permissions';
import { query, queryOne } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GP-07.4 — the permissions of one role.
 *
 * Grouped by domain, with every permission in the registry shown whether or not it is
 * granted: a permission that is simply absent from the screen is indistinguishable from
 * one that is denied, and an owner deciding what to grant needs to see both.
 *
 * Sensitive permissions are marked. They are the ones that change authority, reach
 * customer records in bulk, or touch security configuration.
 */
export default async function RolePermissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const identity = await requireAnyPermission(['roles.view', 'roles.manage']);
  const flash = await searchParams;
  const manage = can(identity, 'roles.manage');
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const role = await queryOne<{
    id: number;
    key: string;
    name: string;
    description: string;
    is_owner: boolean;
    is_system: boolean;
  }>('SELECT id, key, name, description, is_owner, is_system FROM admin_roles WHERE id = $1', [id]);
  if (!role) notFound();

  const [granted, holders] = await Promise.all([
    query<{ permission_key: string }>('SELECT permission_key FROM admin_role_permissions WHERE role_id = $1', [role.id]),
    query<{ id: number; name: string; is_active: boolean }>(
      'SELECT id, name, is_active FROM admins WHERE role_id = $1 ORDER BY id',
      [role.id],
    ),
  ]);
  const held = new Set(granted.map((row) => row.permission_key));
  const preset = ROLE_PRESETS[role.key];

  if (role.is_owner) {
    return (
      <>
        <PageHeader title={role.name} description="The owner role is resolved as every permission." />
        <InlineMessage tone="info">
          The owner&rsquo;s authority is the role&rsquo;s owner flag, not a list of grants, so there is nothing to edit
          here. Migration 0008 enforces that: a single owner role can exist, it cannot be deleted, it cannot be demoted
          while an account holds it, and the last active owner cannot be disabled or deleted.
        </InlineMessage>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={role.name}
        description={role.description || 'What an account in this role may do.'}
        meta={
          <>
            <Pill tone={held.size === 0 ? 'warning' : 'info'}>
              {held.size} of {PERMISSIONS.length} granted
            </Pill>
            <Pill tone="neutral">
              {holders.length} administrator{holders.length === 1 ? '' : 's'}
            </Pill>
            {role.is_system ? <Pill tone="neutral">Preset</Pill> : null}
          </>
        }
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

      {holders.length > 0 ? (
        <InlineMessage tone="warning">
          Saving changes the authority of {holders.length} account{holders.length === 1 ? '' : 's'} and signs{' '}
          {holders.length === 1 ? 'it' : 'them'} out of every session, so the new permissions apply on the next sign-in
          rather than whenever a cookie happens to expire.
        </InlineMessage>
      ) : null}

      <form action={saveRolePermissions} className="space-y-5">
        <input type="hidden" name="id" value={role.id} />

        {PERMISSION_GROUPS.map((group) => {
          const items = PERMISSIONS.filter((permission) => permission.group === group.key);
          if (items.length === 0) return null;
          return (
            <Panel key={group.key} padded>
              <PanelHeader
                title={group.label}
                description={`${items.filter((i) => held.has(i.key)).length} of ${items.length} granted.`}
              />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {items.map((permission) => (
                  <label key={permission.key} className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      name="permission"
                      value={permission.key}
                      defaultChecked={held.has(permission.key)}
                      disabled={!manage}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--rb-accent)]"
                    />
                    <span className="min-w-0">
                      <span className="text-ink block text-[0.9rem] font-medium">
                        {permission.label}
                        {permission.sensitive ? (
                          <span className="ml-2 align-middle">
                            <Pill tone="warning">Sensitive</Pill>
                          </span>
                        ) : null}
                      </span>
                      <span className="text-muted block text-[0.82rem]">{permission.description}</span>
                      <span className="text-subtle block font-mono text-[0.75rem]">{permission.key}</span>
                    </span>
                  </label>
                ))}
              </div>
            </Panel>
          );
        })}

        {preset ? (
          <Panel padded>
            <PanelHeader
              title="Shipped preset"
              description="What this role granted when it was created, for comparison. Editing never writes these back; the access sync restores them only when run with --reset."
            />
            <p className="text-muted mt-3 text-[0.84rem]">
              {preset.length} permission{preset.length === 1 ? '' : 's'}:{' '}
              <span className="font-mono text-[0.78rem]">{preset.join(', ')}</span>
            </p>
          </Panel>
        ) : null}

        {manage ? (
          <FormActions submitLabel="Save permissions" cancelHref="/admin/access/roles">
            {!role.is_system && holders.length === 0 ? (
              <button type="submit" formAction={deleteRole} className="ad-btn ad-btn-danger">
                Delete role
              </button>
            ) : null}
          </FormActions>
        ) : (
          <InlineMessage tone="info">
            You can see what this role grants, but not change it. That needs the &ldquo;Manage roles&rdquo; permission.
          </InlineMessage>
        )}
      </form>
    </>
  );
}
