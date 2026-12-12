import { BilingualField, Field as FieldShell, fieldProps, FormSection, Toggle } from '../kit/form';
import { MediaField, MediaListField, type MediaSummary } from '../kit/MediaField';
import type { Field, FieldGroup } from '@/lib/cms/schema';
import { fieldColumns } from '@/lib/cms/schema';
import type { Choice } from '@/lib/cms/records';
import type { CtaRow } from '@/lib/cms/cta';

/**
 * GP-04 — one renderer for every CMS field.
 *
 * The admin modules for products, projects, case studies, industries, technology,
 * why-us points, team, capabilities and announcements are the same screen driven by
 * different field descriptions. That is deliberate: the brief asks for consistent
 * management experiences across all new modules, and nine hand-written editors would
 * have drifted apart within a week — one would get the ALT-text warning, another the
 * character counter, a third neither.
 *
 * Nothing here invents a control a stored column cannot hold. The field vocabulary and
 * the columns are defined together in `src/lib/cms/schema.ts`.
 */

export type FieldContext = {
  media: Map<number, MediaSummary>;
  ctas: CtaRow[];
  choices: Partial<Record<'services' | 'products' | 'projects', Choice[]>>;
  errors?: Record<string, string>;
};

const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));

function listValue(value: unknown): string {
  if (Array.isArray(value)) return value.map((v) => String(v)).join('\n');
  return text(value);
}

function factsValue(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .map((f) => {
      const o = f as { label?: unknown; value?: unknown };
      return `${text(o.label)}|${text(o.value)}`;
    })
    .join('\n');
}

function linksValue(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value
    .map((f) => {
      const o = f as { label?: unknown; href?: unknown };
      return `${text(o.label)}|${text(o.href)}`;
    })
    .join('\n');
}

function idList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

function CtaSelect({
  name,
  label,
  hint,
  value,
  ctas,
}: {
  name: string;
  label: string;
  hint?: string;
  value: unknown;
  ctas: CtaRow[];
}) {
  const current = Number(value) || 0;
  return (
    <FieldShell label={label} name={name} hint={hint ?? 'Buttons are defined once under Calls to action and reused.'} optionalNote>
      <select {...fieldProps(name, { hint: true })} className="ad-input" defaultValue={current ? String(current) : ''}>
        <option value="">No button</option>
        {ctas.map((cta) => (
          <option key={cta.id} value={String(cta.id)}>
            {cta.label_en || cta.label_bn || `Button ${cta.id}`}
            {cta.is_active ? '' : ' (turned off)'}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

function RelationPicker({
  field,
  value,
  choices,
}: {
  field: Field;
  value: unknown;
  choices: Choice[];
}) {
  const selected = new Set(idList(value));
  if (!choices.length) {
    return (
      <FieldShell label={field.label} name={field.name} hint={`No ${field.target} exist yet, so there is nothing to link.`}>
        <input type="hidden" name={field.name} value="" />
        <p className="text-subtle text-[0.86rem]">Nothing to choose from yet.</p>
      </FieldShell>
    );
  }
  return (
    <fieldset>
      <legend className="ad-label">{field.label}</legend>
      {field.hint ? <p className="text-muted mb-2 text-[0.82rem]">{field.hint}</p> : null}
      <div className="grid gap-1.5 sm:grid-cols-2">
        {choices.map((choice) => (
          <label key={choice.id} className="flex items-start gap-2 text-[0.88rem]">
            <input
              type="checkbox"
              name={field.name}
              value={String(choice.id)}
              defaultChecked={selected.has(choice.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--rb-accent)]"
            />
            <span className="min-w-0">
              <span className="text-ink block">{choice.label}</span>
              {choice.status && choice.status !== 'published' ? (
                <span className="text-subtle block text-[0.78rem]">Not on the website yet</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RenderField({
  field,
  row,
  ctx,
}: {
  field: Field;
  row: Record<string, unknown>;
  ctx: FieldContext;
}) {
  const error = (name: string) => ctx.errors?.[name];

  switch (field.type) {
    case 'text':
    case 'slug':
    case 'url':
      if (field.bilingual) {
        return (
          <BilingualField
            label={field.label}
            baseName={field.name}
            hint={field.hint}
            required={field.required}
            errors={ctx.errors}
            render={(name) => (
              <input
                {...fieldProps(name, { error: error(name) })}
                className="ad-input"
                maxLength={field.max}
                defaultValue={text(row[name])}
              />
            )}
          />
        );
      }
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint} required={field.required} error={error(field.name)}>
          <input
            {...fieldProps(field.name, { hint: Boolean(field.hint), error: error(field.name), required: field.required })}
            className="ad-input"
            maxLength={field.max}
            defaultValue={text(row[field.name])}
            placeholder={field.type === 'url' ? 'https://' : undefined}
          />
        </FieldShell>
      );

    case 'textarea':
      if (field.bilingual) {
        return (
          <BilingualField
            label={field.label}
            baseName={field.name}
            hint={field.hint}
            required={field.required}
            errors={ctx.errors}
            render={(name) => (
              <textarea
                {...fieldProps(name, { error: error(name) })}
                className="ad-input"
                rows={field.rows ?? 3}
                maxLength={field.max}
                defaultValue={text(row[name])}
              />
            )}
          />
        );
      }
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint} required={field.required} error={error(field.name)}>
          <textarea
            {...fieldProps(field.name, { hint: Boolean(field.hint), error: error(field.name) })}
            className="ad-input"
            rows={field.rows ?? 3}
            maxLength={field.max}
            defaultValue={text(row[field.name])}
          />
        </FieldShell>
      );

    case 'list':
      if (field.bilingual) {
        return (
          <BilingualField
            label={field.label}
            baseName={field.name}
            hint={field.hint ?? 'One per line.'}
            errors={ctx.errors}
            render={(name) => (
              <textarea
                {...fieldProps(name, { error: error(name) })}
                className="ad-input"
                rows={field.rows ?? 4}
                defaultValue={listValue(row[name])}
              />
            )}
          />
        );
      }
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint ?? 'One per line.'}>
          <textarea {...fieldProps(field.name, { hint: true })} className="ad-input" rows={field.rows ?? 4} defaultValue={listValue(row[field.name])} />
        </FieldShell>
      );

    case 'tags':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint ?? 'Separate with commas.'} optionalNote>
          <input {...fieldProps(field.name, { hint: true })} className="ad-input" defaultValue={listValue(row[field.name]).replace(/\n/g, ', ')} />
        </FieldShell>
      );

    case 'bool':
      return <Toggle name={field.name} label={field.label} hint={field.hint} defaultChecked={row[field.name] === true} />;

    case 'int':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint}>
          <input
            {...fieldProps(field.name, { hint: Boolean(field.hint) })}
            type="number"
            inputMode="numeric"
            className="ad-input"
            defaultValue={text(row[field.name] ?? 0)}
          />
        </FieldShell>
      );

    case 'select':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint}>
          <select {...fieldProps(field.name, { hint: Boolean(field.hint) })} className="ad-input" defaultValue={text(row[field.name])}>
            {(field.options ?? []).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FieldShell>
      );

    case 'date':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint} optionalNote>
          <input
            {...fieldProps(field.name, { hint: Boolean(field.hint) })}
            type="date"
            className="ad-input"
            defaultValue={text(row[field.name]).slice(0, 10)}
          />
        </FieldShell>
      );

    case 'facts':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint ?? 'One per line, as Label|Value.'}>
          <textarea {...fieldProps(field.name, { hint: true })} className="ad-input" rows={field.rows ?? 4} defaultValue={factsValue(row[field.name])} />
        </FieldShell>
      );

    case 'links':
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint ?? 'One per line, as Label|https://…'}>
          <textarea {...fieldProps(field.name, { hint: true })} className="ad-input" rows={field.rows ?? 4} defaultValue={linksValue(row[field.name])} />
        </FieldShell>
      );

    case 'media':
      return (
        <MediaField
          name={field.name}
          label={field.label}
          hint={field.hint}
          accept={field.accept ?? 'image'}
          required={field.required}
          initial={ctx.media.get(Number(row[field.name])) ?? null}
        />
      );

    case 'media-list':
      return (
        <MediaListField
          name={field.name}
          label={field.label}
          hint={field.hint}
          accept={field.accept ?? 'image'}
          initial={idList(row[field.name])
            .map((id) => ctx.media.get(id))
            .filter((m): m is MediaSummary => Boolean(m))}
        />
      );

    case 'cta':
      return <CtaSelect name={field.name} label={field.label} hint={field.hint} value={row[field.name]} ctas={ctx.ctas} />;

    case 'relation':
      return <RelationPicker field={field} value={row[field.name]} choices={ctx.choices[field.target ?? 'services'] ?? []} />;

    case 'relation-one': {
      const choices = ctx.choices[field.target ?? 'services'] ?? [];
      return (
        <FieldShell label={field.label} name={field.name} hint={field.hint} optionalNote>
          <select {...fieldProps(field.name, { hint: Boolean(field.hint) })} className="ad-input" defaultValue={text(row[field.name])}>
            <option value="">Not linked</option>
            {choices.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.label}
              </option>
            ))}
          </select>
        </FieldShell>
      );
    }
  }
}

/** Every field a record needs, grouped as the schema describes. */
export function RenderGroups({
  groups,
  row,
  ctx,
}: {
  groups: FieldGroup[];
  row: Record<string, unknown>;
  ctx: FieldContext;
}) {
  return (
    <>
      {groups.map((group) => (
        <FormSection key={group.title} title={group.title} description={group.description}>
          {group.fields.map((field) => (
            <RenderField key={fieldColumns(field).join('|')} field={field} row={row} ctx={ctx} />
          ))}
        </FormSection>
      ))}
    </>
  );
}
