'use client';

import { useState } from 'react';
import DataTable, { type Column } from '@/components/admin/kit/DataTable';
import DestinationPicker from '@/components/admin/kit/DestinationPicker';
import MediaPicker from '@/components/admin/kit/MediaPicker';
import RowActions from '@/components/admin/kit/RowActions';
import { ConfirmDialog, Dialog } from '@/components/admin/kit/Dialog';
import { Tabs } from '@/components/admin/kit/Tabs';
import { useToast } from '@/components/admin/kit/Toast';
import { FilterBar, Pagination, SearchField } from '@/components/admin/kit/controls';
import { EmptyState, ErrorState, InlineMessage, LoadingState, Unavailable } from '@/components/admin/kit/feedback';
import {
  BilingualField,
  Field,
  FormActions,
  FormGrid,
  FormSection,
  LangNote,
  Toggle,
} from '@/components/admin/kit/form';
import { MetricCard } from '@/components/admin/kit/MetricCard';
import { Panel } from '@/components/admin/kit/surfaces';
import { Pill, PublishPill, StatusPill, VisibilityPill } from '@/components/admin/kit/status';
import { IconEdit, IconTrash } from '@/components/admin/icons';

/**
 * GP-03 — the interactive half of the component library.
 *
 * Client-side because the dialogs, menus, tables and pickers are interactive and
 * reviewing them means using them. The rows below are obviously fake sample data and
 * are labelled as such; nothing here reads or writes the database.
 */

type SampleRow = { id: number; name: string; kind: string; order: number; active: boolean };

const SAMPLE: SampleRow[] = [
  { id: 1, name: 'Sample row one', kind: 'Example', order: 10, active: true },
  { id: 2, name: 'Sample row two', kind: 'Example', order: 20, active: false },
  { id: 3, name: 'Sample row three', kind: 'Example', order: 30, active: true },
];

export default function ComponentGallery() {
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const columns: Column<SampleRow>[] = [
    {
      id: 'name',
      header: 'Name',
      primary: true,
      sortValue: (r) => r.name,
      searchValue: (r) => r.name,
      cell: (r) => <span className="text-heading font-semibold">{r.name}</span>,
    },
    { id: 'kind', header: 'Kind', sortValue: (r) => r.kind, cell: (r) => r.kind },
    {
      id: 'order',
      header: 'Order',
      width: '5.5rem',
      sortValue: (r) => r.order,
      cell: (r) => <span className="tabular-nums">{r.order}</span>,
    },
    {
      id: 'extra',
      header: 'Optional column',
      optional: true,
      hiddenByDefault: true,
      cell: () => <span className="text-subtle">Hidden by default</span>,
    },
    { id: 'active', header: 'Visible', width: '8rem', cell: (r) => <VisibilityPill active={r.active} /> },
  ];

  return (
    <div className="space-y-8">
      <Section id="status" title="Status chips" note="Six tones, all AA in both themes.">
        <div className="flex flex-wrap gap-2">
          <Pill tone="neutral">Neutral</Pill>
          <Pill tone="info">Info</Pill>
          <Pill tone="success">Success</Pill>
          <Pill tone="warning">Warning</Pill>
          <Pill tone="danger">Danger</Pill>
          <Pill tone="accent">Accent</Pill>
          <StatusPill status="pending" />
          <StatusPill status="in_review" />
          <StatusPill status="completed" />
          <VisibilityPill active />
          <VisibilityPill active={false} />
          <PublishPill status="published" />
          <PublishPill status="draft" />
        </div>
      </Section>

      <Section id="metrics" title="Metric cards" note="A metric with no data says so rather than showing zero.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="A real count" value={42} compare="31 in the previous period" />
          <MetricCard label="Linked metric" value={7} href="/admin/inquiries" hint="Clicks through to the list." />
          <MetricCard label="Not measured" value={null} unavailableReason="Nothing in this system records it." />
          <MetricCard label="Zero is a real answer" value={0} compare="Genuinely none, unlike the card beside it" />
        </div>
      </Section>

      <Section id="buttons" title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="ad-btn ad-btn-primary">
            Primary
          </button>
          <button type="button" className="ad-btn ad-btn-ghost">
            Secondary
          </button>
          <button type="button" className="ad-btn ad-btn-danger">
            <IconTrash size={15} />
            Destructive
          </button>
          <button type="button" className="ad-btn ad-btn-primary" disabled>
            Disabled
          </button>
        </div>
      </Section>

      <Section id="messages" title="Messages and feedback">
        <div className="space-y-3">
          <InlineMessage tone="info">An informational note that stays on the page.</InlineMessage>
          <InlineMessage tone="success">Something finished successfully.</InlineMessage>
          <InlineMessage tone="warning">Something needs attention before saving.</InlineMessage>
          <InlineMessage tone="danger">Something was rejected and must be fixed.</InlineMessage>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="ad-btn ad-btn-ghost" onClick={() => toast('Saved.', 'success')}>
              Show a success toast
            </button>
            <button type="button" className="ad-btn ad-btn-ghost" onClick={() => toast('Could not save.', 'danger')}>
              Show an error toast
            </button>
            <Unavailable why="Example of the unavailable marker." />
          </div>
        </div>
      </Section>

      <Section id="states" title="Empty, loading and error states">
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel className="overflow-hidden">
            <EmptyState title="Nothing here yet" hint="What the owner should do next goes here." />
          </Panel>
          <Panel className="overflow-hidden">
            <LoadingState rows={4} />
          </Panel>
          <Panel className="overflow-hidden">
            <ErrorState detail="A short, non-technical description. Never a raw database message." />
          </Panel>
        </div>
      </Section>

      <Section
        id="table"
        title="Data table"
        note="Search, sort, optional columns, row actions and paging. Becomes stacked cards below 768px."
      >
        <DataTable
          tableId="gallery-sample"
          caption="Sample rows"
          rows={SAMPLE}
          columns={columns}
          rowKey={(r) => r.id}
          pageSize={2}
          searchPlaceholder="Search sample rows"
          rowActions={(r) => (
            <RowActions
              label={`Actions for ${r.name}`}
              actions={[
                { kind: 'button', label: 'Edit', icon: <IconEdit size={14} />, onSelect: () => toast('Edit (sample)') },
                {
                  kind: 'button',
                  label: 'Delete',
                  icon: <IconTrash size={14} />,
                  destructive: true,
                  onSelect: () => setConfirmOpen(true),
                },
              ]}
            />
          )}
        />
      </Section>

      <Section id="controls" title="List controls" note="For lists that filter in SQL rather than in the browser.">
        <Panel padded>
          <div className="flex flex-wrap items-center gap-3">
            <FilterBar
              label="Sample filter"
              active="all"
              hrefFor={() => '/admin/dev/components#controls'}
              options={[
                { value: 'all', label: 'All', count: 12 },
                { value: 'a', label: 'Pending', count: 4 },
                { value: 'b', label: 'Done', count: 8 },
              ]}
            />
            <div className="flex w-full min-w-0 justify-end sm:ms-auto sm:w-auto sm:flex-1">
              <SearchField label="Sample search" placeholder="Search" />
            </div>
          </div>
        </Panel>
        <Panel className="mt-3 overflow-hidden">
          <Pagination page={2} pageCount={5} total={94} pageSize={20} hrefFor={() => '/admin/dev/components#controls'} />
        </Panel>
      </Section>

      <Section id="tabs" title="Tabs">
        <Tabs
          label="Sample tabs"
          active="one"
          items={[
            { id: 'one', label: 'First', href: '/admin/dev/components#tabs' },
            { id: 'two', label: 'Second', href: '/admin/dev/components#tabs', count: 3 },
            { id: 'three', label: 'Third', href: '/admin/dev/components#tabs' },
          ]}
        />
      </Section>

      <Section id="dialogs" title="Dialogs" note="Focus moves in, is trapped, and returns to the trigger on close.">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ad-btn ad-btn-ghost" onClick={() => setDialogOpen(true)}>
            Open dialog
          </button>
          <button type="button" className="ad-btn ad-btn-danger" onClick={() => setConfirmOpen(true)}>
            Open type-to-confirm
          </button>
        </div>
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title="A dialog"
          description="Escape closes it, Tab cycles inside it, and the page behind does not scroll."
          footer={
            <>
              <button type="button" className="ad-btn ad-btn-ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </button>
              <button type="button" className="ad-btn ad-btn-primary" onClick={() => setDialogOpen(false)}>
                Done
              </button>
            </>
          }
        >
          <p className="text-muted text-[0.9rem]">Dialog body content goes here.</p>
        </Dialog>
        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            toast('Nothing was deleted — this is a preview.', 'info');
          }}
          title="Delete this sample?"
          description="Confirm stays disabled until the word is typed exactly."
          confirmLabel="Delete"
          confirmWord="delete"
        />
      </Section>

      <Section id="form" title="Form system">
        <form
          className="max-w-3xl space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            toast('This form does not save anything.', 'info');
          }}
        >
          <FormSection title="A grouped section" description="Each group has its own heading and description.">
            <LangNote />
            <FormGrid>
              <Field label="A required field" name="sample_required" required hint="Hints sit under the control.">
                <input id="sample_required" className="ad-input" aria-describedby="sample_required-hint" />
              </Field>
              <Field label="A rejected field" name="sample_error" error="This value is not allowed.">
                <input
                  id="sample_error"
                  className="ad-input"
                  aria-invalid
                  aria-describedby="sample_error-error"
                  defaultValue="bad value"
                />
              </Field>
            </FormGrid>
            <BilingualField
              label="Bilingual text"
              baseName="sample_text"
              hint="Side by side so the two can be compared."
              render={(name, lang) => <input id={name} name={name} lang={lang} className="ad-input" />}
            />
            <Toggle name="sample_toggle" label="A switch" hint="With its own explanation." defaultChecked />
          </FormSection>

          <DestinationPicker
            name="sample_destination"
            services={[{ id: 1, title: 'Sample service' }]}
            hint="Try External website and paste javascript:alert(1) — it is rejected."
          />

          <MediaPicker name="sample_media" hint="Validates the path or address and warns when the description is missing." />

          <FormActions submitLabel="Save (does nothing)" cancelHref="/admin/dev/components" />
        </form>
      </Section>
    </div>
  );
}

function Section({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <div className="mb-3">
        <h2 id={`${id}-heading`} className="font-display text-heading text-[1.05rem] font-semibold">
          {title}
        </h2>
        {note ? <p className="text-muted mt-0.5 text-[0.86rem]">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}
