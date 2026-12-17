import { createRole } from '@/app/admin/access-actions';
import { Field, FormActions, FormGrid, FormSection, fieldProps } from '@/components/admin/kit/form';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { requirePermission } from '@/lib/access/guard';

export const dynamic = 'force-dynamic';

/** GP-07.4 — a new role. It starts with nothing granted, and that is deliberate. */
export default async function NewRolePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requirePermission('roles.manage');
  const flash = await searchParams;

  return (
    <>
      <PageHeader
        title="Add role"
        description="A role names a set of permissions. The new one grants nothing until you choose its permissions on the next screen."
      />

      {flash.error ? (
        <InlineMessage tone="danger" className="mb-5">
          {flash.error}
        </InlineMessage>
      ) : null}

      <form action={createRole} className="space-y-5">
        <FormSection
          title="The role"
          description="The key is what the system stores and cannot be changed afterwards; the name is what people read."
        >
          <FormGrid>
            <Field label="Key" name="key" required hint="Lowercase letters, numbers and underscores, e.g. finance_viewer.">
              <input
                {...fieldProps('key', { required: true, hint: true })}
                type="text"
                maxLength={40}
                pattern="[a-z][a-z0-9_]{2,39}"
                className="ad-input font-mono"
              />
            </Field>
            <Field label="Name" name="name" required>
              <input {...fieldProps('name', { required: true })} type="text" maxLength={80} className="ad-input" />
            </Field>
          </FormGrid>
          <div className="mt-4">
            <Field label="Description" name="description" optionalNote>
              <input {...fieldProps('description')} type="text" maxLength={300} className="ad-input" />
            </Field>
          </div>
        </FormSection>

        <InlineMessage tone="info">
          A role cannot be given the owner flag from here. The owner role is created by the migration, there is only ever
          one, and the database enforces that.
        </InlineMessage>

        <FormActions submitLabel="Create role" cancelHref="/admin/access/roles" />
      </form>
    </>
  );
}
