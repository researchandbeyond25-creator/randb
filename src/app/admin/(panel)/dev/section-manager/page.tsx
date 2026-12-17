import { requirePermission } from '@/lib/access/guard';
import { PageHeader, Panel, PanelHeader } from '@/components/admin/kit/surfaces';
import { Pill } from '@/components/admin/kit/status';
import { IconDrag, IconEye, IconEyeOff, IconInfo } from '@/components/admin/icons';
import { getLandingData } from '@/lib/data';
import { defaultBusinessContent } from '@/lib/content/defaults';
import {
  DEFAULT_SECTIONS,
  isSectionRenderable,
  SECTION_ORDER,
  STRUCTURAL_SECTIONS,
} from '@/lib/content/sections';
import type { SectionKey } from '@/lib/content/types';

/**
 * GP-03 — Homepage Section Manager, read-only preview.
 *
 * Shows the real state of the live homepage: for each of the 19 sections in the
 * GP-02B registry, whether it is enabled, whether it currently has content, and
 * therefore whether it is on the page right now. The verdict comes from
 * isSectionRenderable — the same function the homepage itself calls — so this cannot
 * drift from what a visitor sees.
 *
 * It has no controls that save. The brief forbids presenting temporary state as saved
 * configuration, and there is no table behind section order or visibility yet, so a
 * working toggle would either lie or need a schema change. The drag handle and the
 * visibility control are shown disabled, with the reason stated, so the shape of the
 * eventual screen can be reviewed without pretending it works.
 */

const LABELS: Record<SectionKey, string> = {
  announcement: 'Announcement bar',
  header: 'Header',
  hero: 'Hero',
  capabilities: 'Capability strip',
  services: 'Services',
  products: 'Products',
  projects: 'Projects',
  'case-studies': 'Case studies',
  industries: 'Industries',
  technology: 'Technology',
  'why-us': 'Why us',
  process: 'Process',
  about: 'About',
  testimonials: 'Testimonials',
  insights: 'Insights',
  faq: 'FAQ',
  consultation: 'Consultation form',
  'final-cta': 'Final call to action',
  footer: 'Footer',
};

const SOURCE: Record<SectionKey, string> = {
  announcement: 'Announcement record (not built)',
  header: 'Structural',
  hero: 'Settings + structural copy',
  capabilities: 'Capability records, with built-in defaults',
  services: 'services table',
  products: 'Product records (not built)',
  projects: 'Project records (not built)',
  'case-studies': 'Case study records (not built)',
  industries: 'Industry records (not built)',
  technology: 'Tool marquee today; technology groups supersede it',
  'why-us': 'Why-us records (not built)',
  process: 'Built-in copy',
  about: 'settings + stats + team records',
  testimonials: 'testimonials table',
  insights: 'Insight records (not built)',
  faq: 'faqs table',
  consultation: 'Structural',
  'final-cta': 'Final CTA record (not built)',
  footer: 'Structural',
};

export default async function SectionManagerPreview() {
  await requirePermission('settings.view');

  // The real homepage data, in English. Bangla resolves the same section set, because
  // the predicate looks at record counts rather than at which language is filled in.
  const landing = await getLandingData('en');
  const business = defaultBusinessContent('en');

  const config = new Map(DEFAULT_SECTIONS.map((s) => [s.key, s]));
  const rows = SECTION_ORDER.map((key) => {
    const entry = config.get(key);
    const enabled = entry?.enabled ?? false;
    const hasContent = isSectionRenderable(key, business, landing);
    return {
      key,
      label: LABELS[key],
      source: SOURCE[key],
      sortOrder: entry?.sort_order ?? 0,
      structural: STRUCTURAL_SECTIONS.has(key),
      enabled,
      hasContent,
      live: enabled && hasContent,
    };
  });

  const liveCount = rows.filter((r) => r.live).length;

  return (
    <>
      <PageHeader
        title="Homepage sections"
        description="Which of the 19 homepage sections are on the live site right now, and why."
        meta={
          <span className="text-muted text-[0.86rem]">
            {liveCount} of {rows.length} sections are showing
          </span>
        }
      />

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Section order"
          description="Read from the live section registry. Reordering is not saved yet."
        />

        <ul>
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              style={{ borderTop: '1px solid var(--rb-ad-line)' }}
            >
              <span
                className="text-subtle shrink-0 cursor-not-allowed opacity-40"
                aria-hidden="true"
                title="Reordering is not available yet"
              >
                <IconDrag size={15} />
              </span>

              <span className="text-subtle w-8 shrink-0 text-[0.8rem] tabular-nums">{row.sortOrder}</span>

              <span className="min-w-0 flex-1">
                <span className="text-heading block text-[0.92rem] font-semibold">{row.label}</span>
                <span className="text-subtle block text-[0.8rem]">{row.source}</span>
              </span>

              <span className="flex shrink-0 flex-wrap items-center gap-2">
                {row.structural ? <Pill tone="neutral">Always on</Pill> : null}
                {row.live ? (
                  <Pill tone="success">
                    <IconEye size={12} />
                    On the site
                  </Pill>
                ) : row.enabled ? (
                  <Pill tone="warning">
                    <IconEyeOff size={12} />
                    Hidden — no content
                  </Pill>
                ) : (
                  <Pill tone="neutral">
                    <IconEyeOff size={12} />
                    Turned off
                  </Pill>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel padded className="mt-5">
        <h2 className="text-heading flex items-center gap-2 text-[0.95rem] font-semibold">
          <IconInfo size={15} />
          Why a section is hidden
        </h2>
        <p className="text-muted mt-2 text-[0.88rem] leading-relaxed">
          Every section above is enabled. A section still stays off the homepage until it has something real to
          show, so a heading never appears above blank space. The sections marked “no content” are waiting on
          records — products, projects, case studies, industries, insights and the rest — which the business
          content editors will create. Nothing needs to be switched on when that happens: the section appears on
          its own as soon as its first record is published.
        </p>
        <p className="text-muted mt-3 text-[0.88rem] leading-relaxed">
          Reordering and switching sections off are not saved anywhere yet. Storing them needs a section
          configuration table, which is a schema change and therefore out of scope for this batch.
        </p>
      </Panel>
    </>
  );
}
