import { requirePermission } from '@/lib/access/guard';
import { InlineMessage } from '@/components/admin/kit/feedback';
import { Field, FormActions, FormGrid, FormSection } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/surfaces';
import { getSettings } from '@/lib/data';
import { SETTING_FIELDS, SETTING_GROUPS } from '@/lib/settings';
import { changePassword, saveSettings } from '../../actions';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; pw_saved?: string; pw_error?: string }>;
}) {
  await requirePermission('settings.view');
  const { saved, pw_saved, pw_error } = await searchParams;
  const settings = await getSettings();

  return (
    <>
      <PageHeader title="Settings" description="Contact details and text shown on the website." />

      {saved ? (
        <InlineMessage tone="success" className="mb-5">
          Settings saved. The website now shows the update.
        </InlineMessage>
      ) : null}

      <form action={saveSettings} className="max-w-3xl space-y-5">
        {SETTING_GROUPS.map((group) => (
          <FormSection key={group.id} title={group.title}>
            {SETTING_FIELDS.filter((f) => f.group === group.id).map((field) => (
              <Field key={field.key} label={field.label} name={field.key} hint={field.help}>
                {field.multiline ? (
                  <textarea
                    id={field.key}
                    name={field.key}
                    rows={5}
                    defaultValue={settings[field.key]}
                    className="ad-input resize-y"
                    aria-describedby={field.help ? `${field.key}-hint` : undefined}
                  />
                ) : (
                  <input
                    id={field.key}
                    name={field.key}
                    defaultValue={settings[field.key]}
                    className="ad-input"
                    aria-describedby={field.help ? `${field.key}-hint` : undefined}
                  />
                )}
              </Field>
            ))}
          </FormSection>
        ))}
        <FormActions submitLabel="Save settings" />
      </form>

      <div className="mt-10 max-w-3xl">
        <h2 id="password" className="text-subtle mb-2.5 text-[0.78rem] font-bold tracking-wide uppercase">
          Account security
        </h2>
        <form action={changePassword} className="space-y-5">
          <FormSection
            title="Change password"
            description="You stay signed in on this device; other devices are signed out."
          >
            {pw_saved ? <InlineMessage tone="success">Password changed.</InlineMessage> : null}
            {pw_error ? <InlineMessage tone="danger">{pw_error}</InlineMessage> : null}

            <Field label="Current password" name="current_password" required>
              <input
                id="current_password"
                name="current_password"
                type="password"
                required
                autoComplete="current-password"
                className="ad-input sm:max-w-sm"
              />
            </Field>
            <FormGrid>
              <Field label="New password" name="new_password" required hint="At least 8 characters.">
                <input
                  id="new_password"
                  name="new_password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="ad-input"
                  aria-describedby="new_password-hint"
                />
              </Field>
              <Field label="Repeat new password" name="confirm_password" required>
                <input
                  id="confirm_password"
                  name="confirm_password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="ad-input"
                />
              </Field>
            </FormGrid>
            <div>
              <button type="submit" className="ad-btn ad-btn-ghost">
                Change password
              </button>
            </div>
          </FormSection>
        </form>
      </div>
    </>
  );
}
