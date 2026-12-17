import { createAdministrator } from '@/app/admin/access-actions';
import { Field, FormActions, FormGrid, FormSection, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';
import { LEAD_SCOPES } from '@/lib/access/permissions';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GP-07.4 — a new administrator account.
 *
 * The owner sets the first password here and passes it on out of band. There is no
 * generated password, because a generated password has to be displayed to be usable, and
 * no invitation email, because this batch authorizes no real message to a real person.
 * Only the hash is stored; nothing echoes the value back, including after a validation
 * failure.
 */
export default async function NewAdministratorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const identity = await requirePermission('admins.manage');
  const flash = await searchParams;
  const roles = await query<{ key: string; name: string; description: string; is_owner: boolean }>(
    'SELECT key, name, description, is_owner FROM admin_roles ORDER BY sort_order, id',
  );
  const assignable = roles.filter((role) => !role.is_owner || identity.isOwner);

  return (
    <>
      <PageHeader
        title="Add administrator"
        description="A new account can sign in as soon as it is created, with exactly the authority its role grants."
      />

      {flash.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {flash.error}
        </InlineMessage>
      ) : null}

      <form action={createAdministrator} className="space-y-5">
        <FormSection title="The person" description="Used to sign in and to name them in the audit trail.">
          <FormGrid>
            <Field label="Name" name="name" required>
              <input {...fieldProps('name', { required: true })} type="text" maxLength={120} className="ad-input" />
            </Field>
            <Field label="Email" name="email" required hint="This is the sign-in identity.">
              <input
                {...fieldProps('email', { required: true, hint: true })}
                type="email"
                maxLength={200}
                autoComplete="off"
                className="ad-input"
              />
            </Field>
          </FormGrid>
        </FormSection>

        <FormSection
          title="Authority"
          description="The role decides what the account may do. The lead reach is separate: it decides which leads the account may read, and holding leads does not widen anything else."
        >
          <FormGrid>
            <Field label="Role" name="role_key" required>
              <select {...fieldProps('role_key', { required: true })} className="ad-input" defaultValue="">
                <option value="">Choose a role</option>
                {assignable.map((role) => (
                  <option key={role.key} value={role.key}>
                    {role.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lead reach" name="lead_scope">
              <select {...fieldProps('lead_scope')} className="ad-input" defaultValue="assigned">
                {LEAD_SCOPES.map((scope) => (
                  <option key={scope.key} value={scope.key}>
                    {scope.label}
                  </option>
                ))}
              </select>
            </Field>
          </FormGrid>
          <ul className="text-muted mt-4 space-y-1.5 text-[0.84rem]">
            {assignable.map((role) => (
              <li key={role.key}>
                <strong className="text-ink">{role.name}:</strong> {role.description}
              </li>
            ))}
          </ul>
        </FormSection>

        <FormSection
          title="First password"
          description="Type a password and give it to them directly. It is hashed immediately and is never shown again, stored in plain text, or emailed. They can change it from Settings once they are in."
        >
          <FormGrid>
            <Field label="Password" name="password" required hint="At least 12 characters.">
              <input
                {...fieldProps('password', { required: true, hint: true })}
                type="password"
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                className="ad-input"
              />
            </Field>
            <Field label="Repeat password" name="confirm" required>
              <input
                {...fieldProps('confirm', { required: true })}
                type="password"
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                className="ad-input"
              />
            </Field>
          </FormGrid>
        </FormSection>

        <FormActions submitLabel="Create administrator" cancelHref="/admin/access/users" />
      </form>
    </>
  );
}
