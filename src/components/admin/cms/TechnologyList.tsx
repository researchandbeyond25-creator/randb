import DeleteButton from '../DeleteButton';
import { Panel, PanelHeader } from '../kit/surfaces';
import { Pill } from '../kit/status';
import { Field, fieldProps, FormGrid, Toggle } from '../kit/form';
import { MediaField } from '../kit/MediaField';
import { removeGroupTechnology, saveGroupTechnology } from '@/app/admin/cms-actions';
import { listTechnologies } from '@/lib/cms/technologies';
import { getMediaMany } from '@/lib/cms/media';
import { toMediaSummary } from '@/lib/cms/form-context';

/**
 * GP-04 — the tools inside one technology group.
 *
 * Shown only on a technology group's own screen, because a tool has no meaning outside
 * its group. Each row is its own small form, so saving one tool cannot overwrite
 * another, and adding one is a single submit rather than a separate page.
 */
export default async function TechnologyList({ groupId }: { groupId: number }) {
  const rows = await listTechnologies(groupId);
  const media = await getMediaMany(
    rows.map((r) => r.logo_media_id).filter((id): id is number => typeof id === 'number'),
  );

  return (
    <Panel className="mt-5 overflow-hidden">
      <PanelHeader
        title="Tools in this group"
        description="A published group shows the tools it contains right now, so adding one here does not need the group republished."
      />

      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.id} className="p-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
              <form action={saveGroupTechnology} className="space-y-3">
                <input type="hidden" name="group_id" value={groupId} />
                <input type="hidden" name="technology_id" value={row.id} />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-heading text-[0.92rem] font-semibold">{row.name}</h3>
                  <span className="flex flex-wrap gap-2">
                    {row.is_featured ? <Pill tone="accent">Featured</Pill> : null}
                    {row.is_active ? <Pill tone="success">Shown</Pill> : <Pill tone="neutral">Hidden</Pill>}
                  </span>
                </div>

                <FormGrid cols={2}>
                  <Field label="Name" name={`name-${row.id}`}>
                    <input
                      id={`name-${row.id}`}
                      name="name"
                      className="ad-input"
                      maxLength={80}
                      defaultValue={row.name}
                      required
                    />
                  </Field>
                  <Field label="Display order" name={`sort-${row.id}`}>
                    <input
                      id={`sort-${row.id}`}
                      name="sort_order"
                      type="number"
                      className="ad-input"
                      defaultValue={String(row.sort_order)}
                    />
                  </Field>
                </FormGrid>

                <FormGrid cols={2}>
                  <Field label="What it is used for (Bangla)" name={`desc-bn-${row.id}`} optionalNote>
                    <input
                      id={`desc-bn-${row.id}`}
                      name="description_bn"
                      className="ad-input"
                      maxLength={300}
                      defaultValue={row.description_bn}
                    />
                  </Field>
                  <Field label="What it is used for (English)" name={`desc-en-${row.id}`} optionalNote>
                    <input
                      id={`desc-en-${row.id}`}
                      name="description_en"
                      className="ad-input"
                      maxLength={300}
                      defaultValue={row.description_en}
                    />
                  </Field>
                </FormGrid>

                <MediaField
                  name="logo_media_id"
                  label="Logo"
                  hint="Add a tool’s mark only where you hold the right to display it. A group reads perfectly well without logos."
                  accept="image"
                  initial={row.logo_media_id ? (toMediaSummaryOrNull(media.get(row.logo_media_id)) ?? null) : null}
                />

                <FormGrid cols={2}>
                  <Toggle name="is_featured" label="Feature this tool" defaultChecked={row.is_featured} />
                  <Toggle name="is_active" label="Show it on the website" defaultChecked={row.is_active} />
                </FormGrid>

                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="ad-btn ad-btn-ghost">
                    Save this tool
                  </button>
                </div>
              </form>

              <form action={removeGroupTechnology} className="mt-3">
                <input type="hidden" name="group_id" value={groupId} />
                <input type="hidden" name="technology_id" value={row.id} />
                <DeleteButton
                  label="Remove"
                  title={`Remove ${row.name}?`}
                  confirmText="It is removed from this group. Untick “Show it on the website” instead if you only want it hidden."
                />
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted px-4 py-5 text-[0.88rem]">
          No tools in this group yet. The group stays off the website until it has at least one.
        </p>
      )}

      <form action={saveGroupTechnology} className="space-y-3 p-4" style={{ borderTop: '1px solid var(--rb-ad-line)' }}>
        <input type="hidden" name="group_id" value={groupId} />
        <h3 className="text-heading text-[0.92rem] font-semibold">Add a tool</h3>
        <FormGrid cols={2}>
          <Field label="Name" name="new-tech-name" required>
            <input
              {...fieldProps('new-tech-name', { required: true })}
              name="name"
              className="ad-input"
              maxLength={80}
              placeholder="PostgreSQL"
            />
          </Field>
          <Field label="Display order" name="new-tech-order">
            <input {...fieldProps('new-tech-order')} name="sort_order" type="number" className="ad-input" defaultValue="0" />
          </Field>
        </FormGrid>
        <FormGrid cols={2}>
          <Field label="What it is used for (Bangla)" name="new-tech-bn" optionalNote>
            <input {...fieldProps('new-tech-bn')} name="description_bn" className="ad-input" maxLength={300} />
          </Field>
          <Field label="What it is used for (English)" name="new-tech-en" optionalNote>
            <input {...fieldProps('new-tech-en')} name="description_en" className="ad-input" maxLength={300} />
          </Field>
        </FormGrid>
        <button type="submit" className="ad-btn ad-btn-primary">
          Add the tool
        </button>
      </form>
    </Panel>
  );
}

function toMediaSummaryOrNull(row: Parameters<typeof toMediaSummary>[0] | undefined) {
  return row ? toMediaSummary(row) : null;
}
