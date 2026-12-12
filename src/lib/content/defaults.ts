import { getDict, type Lang } from '../i18n';
import { EMPTY_BUSINESS_CONTENT, type BusinessContent, type Capability } from './types';

/**
 * GP-02B — the business content the site ships with, before the CMS exists.
 *
 * Scope note, because the line matters: this file holds *positioning the owner
 * approved in the GP-02B brief* — the three business pillars and the closing CTA. It
 * holds no business records. There are no products, projects, case studies, clients,
 * statistics, credentials or testimonials here, and there must never be: those are
 * owner-authored content that arrives through the CMS in GP-04, and until then their
 * sections stay hidden.
 *
 * Everything here is also pure UI copy from the dictionaries, so it is bilingual by
 * construction and the owner can revise it in one place.
 */

/** Research · Intelligence · Technology — the approved three-pillar positioning. */
export function defaultCapabilities(lang: Lang): Capability[] {
  const t = getDict(lang).business.pillars;
  return [
    {
      pillar: 'research',
      title: `${t.research} — ${t.researchSub}`,
      summary: t.researchText,
      icon: 'research',
      href: '#services',
    },
    {
      pillar: 'intelligence',
      title: `${t.intelligence} — ${t.intelligenceSub}`,
      summary: t.intelligenceText,
      icon: 'analysis',
      href: '#services',
    },
    {
      pillar: 'technology',
      title: `${t.technology} — ${t.technologySub}`,
      summary: t.technologyText,
      icon: 'ml',
      href: '#services',
    },
  ];
}

/**
 * The content bundle the public homepage uses today.
 *
 * Only the pillars and the closing CTA are populated. Every record-backed section —
 * products, projects, case studies, industries, technology groups, team, insights —
 * is left empty, so the section registry hides it. They light up on their own once
 * GP-04 publishes real records; no code change is needed at that point.
 */
export function defaultBusinessContent(lang: Lang): BusinessContent {
  return {
    ...EMPTY_BUSINESS_CONTENT,
    capabilities: defaultCapabilities(lang),
    // finalCta stays null on purpose. The footer already opens with a closing CTA band
    // (GP-02A), and the consultation form sits directly above it; a third CTA in that
    // run would be the repetition the brief warns against. The section stays enabled,
    // so configuring one in the CMS makes it appear without a code change.
    finalCta: null,
  };
}
