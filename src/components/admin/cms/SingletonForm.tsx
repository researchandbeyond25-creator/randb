import Link from 'next/link';
import Flash from '../Flash';
import { PageHeader, Panel } from '../kit/surfaces';
import { Pill } from '../kit/status';
import { InlineMessage } from '../kit/feedback';
import { FormActions, LangNote } from '../kit/form';
import { RenderGroups } from './Fields';
import { publishSiteSingleton, saveSiteSingleton, unpublishSiteSingleton } from '@/app/admin/cms-actions';
import { buildFieldContext } from '@/lib/cms/form-context';
import { getSingleton, singletonFields, singletonState, type SingletonDef } from '@/lib/cms/singletons';

/**
 * GP-04 — the screen for a one-of-a-kind piece of the website.
 *
 * Hero, footer and the closing call to action share this, because they share the shape:
 * one record, the same draft-and-publish rule as everything else, and fields described
 * in `src/lib/cms/singletons.ts` rather than written out per screen.
 */

const STATE_LABEL = {
  empty: 'Not set up yet',
  draft: 'Draft — not on the website',
  published: 'Published',
  'published-with-changes': 'Published, with unpublished changes',
} as const;

export default async function SingletonForm({
  def,
  flash,
}: {
  def: SingletonDef;
  flash: { saved?: string; error?: string };
}) {
  const row = await getSingleton(def);
  const fields = singletonFields(def);
  const [ctx, state] = await Promise.all([buildFieldContext(fields, row), singletonState(def)]);

  return (
    <>
      <PageHeader
        title={def.title}
        description={def.description}
        meta={
          <Pill
            tone={state === 'published' ? 'success' : state === 'published-with-changes' ? 'warning' : 'neutral'}
          >
            {STATE_LABEL[state]}
          </Pill>
        }
        actions={
          <Link href="/admin/pages/home/preview" className="ad-btn ad-btn-ghost">
            Preview the draft
          </Link>
        }
      />
      <Flash saved={flash.saved} error={flash.error} />

      {state === 'draft' || state === 'empty' ? (
        <InlineMessage tone="info" className="mb-5">
          Until this is published the website keeps its standard wording. Nothing here is visible to visitors yet.
        </InlineMessage>
      ) : null}
      {state === 'published-with-changes' ? (
        <InlineMessage tone="warning" className="mb-5">
          Your edits are saved as a draft. The website still shows the last published version. Publish below to
          apply them.
        </InlineMessage>
      ) : null}

      <form action={saveSiteSingleton} className="space-y-5">
        <input type="hidden" name="singleton" value={def.key} />
        <Panel padded>
          <LangNote />
        </Panel>
        <RenderGroups groups={def.groups} row={row} ctx={ctx} />
        <FormActions submitLabel="Save as draft" cancelHref="/admin/pages/home" />
      </form>

      <Panel padded className="mt-5">
        <h2 className="text-heading text-[0.95rem] font-semibold">Publishing</h2>
        <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
          Publishing copies the draft to the website in one step. Taking it off the website keeps the draft and
          returns the page to its standard wording.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <form action={publishSiteSingleton}>
            <input type="hidden" name="singleton" value={def.key} />
            <button type="submit" className="ad-btn ad-btn-primary">
              Publish
            </button>
          </form>
          {state === 'published' || state === 'published-with-changes' ? (
            <form action={unpublishSiteSingleton}>
              <input type="hidden" name="singleton" value={def.key} />
              <button type="submit" className="ad-btn ad-btn-ghost">
                Take off the website
              </button>
            </form>
          ) : null}
        </div>
      </Panel>
    </>
  );
}
