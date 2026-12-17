import { requirePermission } from '@/lib/access/guard';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/admin/Flash';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { InlineMessage } from '@/components/admin/kit/feedback';
import {
  BilingualField,
  Field,
  fieldProps,
  FormActions,
  FormGrid,
  FormSection,
  LangNote,
  Toggle,
} from '@/components/admin/kit/form';
import { saveHomeSection } from '@/app/admin/cms-actions';
import { capabilitiesOf, getDraftSections, supports } from '@/lib/cms/page';
import { getBusinessContent } from '@/lib/cms/resolve';
import { diagnoseSection, type SourceDiagnosis } from '@/lib/content/section-data';
import { SECTION_LABELS, SECTION_SOURCES } from '@/lib/cms/section-labels';
import type { SectionKey } from '@/lib/content/types';

/**
 * GP-04 — one section's properties.
 *
 * Every control on this screen is rendered only when the section's component reads the
 * corresponding property. That list lives in `SECTION_CAPABILITIES`, beside the
 * renderer, so a control cannot outlive the behaviour behind it. A section with no
 * properties says so plainly instead of showing a form that saves nothing.
 *
 * There is no CSS box, no HTML box and no script box, by design: the brief forbids them
 * and they would let one content change break every page.
 */

export const dynamic = 'force-dynamic';

const PROPERTIES_WITHOUT_CONTROLS: Record<string, string> = {
  hero: 'The hero’s wording, buttons and image are edited on the Hero screen.',
  announcement: 'An announcement’s wording, dates and button are edited on its own record.',
  consultation: 'The form’s fields come from Services and Business settings.',
  'final-cta': 'Its heading, paragraph and buttons are edited on the Closing call to action screen.',
  header: 'The menu is edited under Navigation.',
  footer: 'The footer’s wording and links are edited on the Footer screen.',
};

/**
 * What this section's record choice will actually do, in the owner's words.
 *
 * GP-04A: the old copy here promised a fallback to all published records. That
 * behaviour is gone, so this says what really happens instead — including the case
 * that matters most, a choice that matches nothing and therefore hides the section.
 */
function SourceWarning({
  diagnosis,
  props,
}: {
  diagnosis: SourceDiagnosis;
  props: { source: string; category: string; empty_fallback: boolean; manual_ids: number[]; limit: number };
}) {
  const { available, selected, empty, broadened, missingIds, unknownCategory } = diagnosis;
  const notes: string[] = [];

  if (missingIds.length) {
    notes.push(
      `These numbers do not match a published record and are ignored: ${missingIds.join(', ')}.`,
    );
  }
  if (unknownCategory) {
    notes.push(`No published record is in the category “${unknownCategory}”.`);
  }
  if (props.source === 'manual' && props.manual_ids.length === 0) {
    notes.push('No record numbers are listed yet, so nothing is selected.');
  }
  if (props.source === 'category' && !props.category.trim()) {
    notes.push('No category is set yet, so nothing is selected.');
  }

  if (available === 0) {
    return (
      <InlineMessage tone="warning">
        There are no published records for this section yet, so it does not appear on the site. Publish a record
        first; the choices above then take effect.
      </InlineMessage>
    );
  }

  if (empty) {
    return (
      <InlineMessage tone="warning">
        <strong>This choice selects no records, so the section is hidden on the site.</strong>{' '}
        {notes.join(' ')} {available} published record{available === 1 ? '' : 's'} {available === 1 ? 'is' : 'are'}{' '}
        available. Change the choice, or turn on the fallback above to show them all.
      </InlineMessage>
    );
  }

  if (broadened) {
    return (
      <InlineMessage tone="warning">
        <strong>Your choice matched nothing, so all {available} published records are shown</strong> because the
        fallback above is on. {notes.join(' ')}
      </InlineMessage>
    );
  }

  return (
    <InlineMessage tone="info">
      This choice selects {selected} of {available} published record{available === 1 ? '' : 's'}
      {props.limit > 0 && selected > props.limit ? `, and shows the first ${props.limit}` : ''}.
      {notes.length ? ` ${notes.join(' ')}` : ''}
    </InlineMessage>
  );
}

export default async function SectionPropertiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission('content.view');
  const { key } = await params;
  const flash = await searchParams;

  const rows = await getDraftSections();
  const row = rows.find((r) => r.key === key);
  if (!row) notFound();

  const sectionKey = row.key as SectionKey;
  const caps = capabilitiesOf(sectionKey);
  const has = (cap: Parameters<typeof supports>[1]) => caps.includes(cap);
  const p = row.props;

  // Measured against what the public page would read, through the same selection code
  // the renderer uses, so this screen cannot promise records a visitor will not see.
  const diagnosis = has('source')
    ? diagnoseSection(sectionKey, await getBusinessContent('en', 'published'), p)
    : null;

  return (
    <>
      <PageHeader
        title={SECTION_LABELS[sectionKey]}
        description={`Content from: ${SECTION_SOURCES[sectionKey]}.`}
        actions={
          <Link href="/admin/pages/home" className="ad-btn ad-btn-ghost">
            Back to the homepage
          </Link>
        }
      />
      <Flash saved={flash.saved} error={flash.error} />

      {!caps.length ? (
        <Panel padded>
          <h2 className="text-heading text-[0.95rem] font-semibold">This section has no layout settings</h2>
          <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
            {PROPERTIES_WITHOUT_CONTROLS[sectionKey] ??
              'Nothing on this section is configurable, so there is nothing to show here.'}
          </p>
          {!row.structural ? (
            <form action={saveHomeSection} className="mt-5">
              <input type="hidden" name="key" value={row.key} />
              <input type="hidden" name="variant" value={row.variant} />
              <Toggle
                name="enabled"
                label="Show this section on the homepage"
                hint="It still only appears when it has content to show."
                defaultChecked={row.enabled}
              />
              <div className="mt-4">
                <button type="submit" className="ad-btn ad-btn-primary">
                  Save
                </button>
              </div>
            </form>
          ) : (
            <p className="text-subtle mt-4 text-[0.85rem]">
              This part of the page cannot be switched off.
            </p>
          )}
        </Panel>
      ) : (
        <form action={saveHomeSection} className="space-y-5">
          <input type="hidden" name="key" value={row.key} />
          <input type="hidden" name="variant" value={row.variant} />

          <FormSection
            title="Visibility"
            description={
              row.structural
                ? 'This part of the page carries the site’s navigation or its enquiry form, so it cannot be switched off.'
                : 'A section only appears when it is on AND has content to show.'
            }
          >
            {row.structural ? (
              <InlineMessage tone="info">Always on.</InlineMessage>
            ) : (
              <Toggle
                name="enabled"
                label="Show this section on the homepage"
                defaultChecked={row.enabled}
              />
            )}
            {has('responsive') ? (
              <FormGrid cols={2}>
                <Toggle
                  name="hide_on_mobile"
                  label="Hide on phones"
                  hint="Below 768 pixels wide."
                  defaultChecked={p.hide_on_mobile}
                />
                <Toggle
                  name="hide_on_desktop"
                  label="Hide on computers"
                  hint="768 pixels wide and above."
                  defaultChecked={p.hide_on_desktop}
                />
              </FormGrid>
            ) : null}
          </FormSection>

          {has('heading') ? (
            <FormSection
              title="Wording"
              description="Leave a field empty to keep the standard wording for this section."
            >
              <LangNote />
              <BilingualField
                label="Eyebrow line"
                baseName="heading_kicker"
                render={(name) => (
                  <input
                    {...fieldProps(name)}
                    className="ad-input"
                    maxLength={80}
                    defaultValue={name.endsWith('_bn') ? row.heading_kicker_bn : row.heading_kicker_en}
                  />
                )}
              />
              <BilingualField
                label="Heading"
                baseName="heading_title"
                render={(name) => (
                  <input
                    {...fieldProps(name)}
                    className="ad-input"
                    maxLength={160}
                    defaultValue={name.endsWith('_bn') ? row.heading_title_bn : row.heading_title_en}
                  />
                )}
              />
              <BilingualField
                label="Paragraph under the heading"
                baseName="heading_lead"
                render={(name) => (
                  <textarea
                    {...fieldProps(name)}
                    className="ad-input"
                    rows={2}
                    maxLength={400}
                    defaultValue={name.endsWith('_bn') ? row.heading_lead_bn : row.heading_lead_en}
                  />
                )}
              />
            </FormSection>
          ) : null}

          {has('align') || has('width') || has('columns') ? (
            <FormSection title="Layout">
              <FormGrid cols={has('columns') ? 3 : 2}>
                {has('align') ? (
                  <Field label="Heading position" name="align">
                    <select {...fieldProps('align')} className="ad-input" defaultValue={p.align}>
                      <option value="start">Left (right in Bangla)</option>
                      <option value="center">Centred</option>
                    </select>
                  </Field>
                ) : null}
                {has('width') ? (
                  <Field label="Content width" name="width">
                    <select {...fieldProps('width')} className="ad-input" defaultValue={p.width}>
                      <option value="narrow">Narrow</option>
                      <option value="default">Standard</option>
                      <option value="wide">Wide</option>
                    </select>
                  </Field>
                ) : null}
                {has('columns') ? (
                  <Field
                    label="Cards per row"
                    name="columns"
                    hint="On a wide screen. Phones always show one."
                  >
                    <select {...fieldProps('columns', { hint: true })} className="ad-input" defaultValue={String(p.columns)}>
                      <option value="2">Two</option>
                      <option value="3">Three</option>
                      <option value="4">Four</option>
                    </select>
                  </Field>
                ) : null}
              </FormGrid>
            </FormSection>
          ) : null}

          {has('background') || has('padding') ? (
            <FormSection title="Appearance and spacing">
              <FormGrid cols={2}>
                {has('background') ? (
                  <Field
                    label="Background"
                    name="background"
                    hint="Two planes, so the page still reads as a sequence of surfaces."
                  >
                    <select {...fieldProps('background', { hint: true })} className="ad-input" defaultValue={p.background}>
                      <option value="default">Standard for this section</option>
                      <option value="canvas">Page background</option>
                      <option value="paper">Raised background</option>
                    </select>
                  </Field>
                ) : null}
                {has('padding') ? (
                  <Field label="Vertical space" name="padding">
                    <select {...fieldProps('padding')} className="ad-input" defaultValue={p.padding}>
                      <option value="compact">Compact</option>
                      <option value="default">Standard</option>
                      <option value="spacious">Spacious</option>
                    </select>
                  </Field>
                ) : null}
              </FormGrid>
            </FormSection>
          ) : null}

          {has('source') || has('limit') || has('sort') ? (
            <FormSection
              title="Which records appear"
              description="Only published records are ever shown here, whatever is chosen."
            >
              <FormGrid cols={has('source') ? 3 : 2}>
                {has('source') ? (
                  <Field label="Choose records" name="source">
                    <select {...fieldProps('source')} className="ad-input" defaultValue={p.source}>
                      <option value="all">All published</option>
                      <option value="featured">Featured only</option>
                      <option value="manual">The ones I list below</option>
                      {has('category') ? <option value="category">One category only</option> : null}
                    </select>
                  </Field>
                ) : null}
                {has('limit') ? (
                  <Field label="Most to show" name="limit" hint="0 means no limit.">
                    <input
                      {...fieldProps('limit', { hint: true })}
                      type="number"
                      min={0}
                      max={48}
                      className="ad-input"
                      defaultValue={String(p.limit)}
                    />
                  </Field>
                ) : null}
                {has('sort') ? (
                  <Field label="Order" name="sort">
                    <select {...fieldProps('sort')} className="ad-input" defaultValue={p.sort}>
                      <option value="order">By each record’s display order</option>
                      <option value="newest">Most recently added first</option>
                    </select>
                  </Field>
                ) : null}
              </FormGrid>
              {has('source') ? (
                <Field
                  label="Record numbers, in the order you want them"
                  name="manual_ids"
                  hint="Separate with commas. Used only when “The ones I list below” is chosen. A record’s number is in its web address in the admin."
                  optionalNote
                >
                  <input
                    {...fieldProps('manual_ids', { hint: true })}
                    className="ad-input"
                    defaultValue={p.manual_ids.join(', ')}
                  />
                </Field>
              ) : null}
              {has('category') ? (
                <Field
                  label="Category"
                  name="category"
                  hint={
                    diagnosis?.categories.length
                      ? `Used only when “One category only” is chosen. In use now: ${diagnosis.categories.join(', ')}.`
                      : 'Used only when “One category only” is chosen. No published record carries a category yet.'
                  }
                  optionalNote
                >
                  <input
                    {...fieldProps('category', { hint: true })}
                    className="ad-input"
                    maxLength={80}
                    list={`${sectionKey}-categories`}
                    defaultValue={p.category}
                  />
                  <datalist id={`${sectionKey}-categories`}>
                    {diagnosis?.categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </Field>
              ) : null}
              {has('source') ? (
                <Toggle
                  name="empty_fallback"
                  label="If my choice matches nothing, show all published records instead"
                  hint="Off by default. Leaving it off means an empty choice hides the section rather than publishing records you did not choose."
                  defaultChecked={p.empty_fallback}
                />
              ) : null}
              {diagnosis ? <SourceWarning diagnosis={diagnosis} props={p} /> : null}
            </FormSection>
          ) : null}

          <FormActions submitLabel="Save as draft" cancelHref="/admin/pages/home" />
        </form>
      )}

      <Panel padded className="mt-5">
        <PanelHeader title="What is not here" />
        <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
          Only the settings this section’s design actually supports are shown. There is no box for custom CSS,
          HTML or JavaScript: a single bad value in one would break every page, and the layout is deliberately
          limited to choices that stay inside the approved design.
        </p>
      </Panel>
    </>
  );
}
