/**
 * GP-04 — the properties the Page Builder is allowed to offer.
 *
 * Every section component takes an optional `presentation` and applies it to its own
 * `<section>` element, its shell and its heading. That is the whole mechanism: there
 * is no wrapper that paints a band around a section which already paints its own, and
 * there is no free-text CSS, no inline style string and no HTML from the admin.
 *
 * A property exists here only because a component reads it. The admin asks this module
 * — through `SECTION_CAPABILITIES` in `src/lib/cms/page.ts` — which controls to show,
 * so a control the renderer ignores cannot appear on the screen.
 */

export type SectionPresentation = {
  /** Bilingual heading overrides, already resolved to one language. */
  kicker?: string;
  title?: string;
  lead?: string;
  align?: 'start' | 'center';
  width?: 'narrow' | 'default' | 'wide';
  columns?: 2 | 3 | 4;
  background?: 'default' | 'canvas' | 'paper';
  padding?: 'compact' | 'default' | 'spacious';
  hideOnMobile?: boolean;
  hideOnDesktop?: boolean;
};

const PADDING: Record<string, string> = {
  compact: 'section-y-tight',
  default: 'section-y',
  spacious: 'section-y-loose',
};

const BACKGROUND: Record<string, string> = {
  canvas: 'band-canvas',
  paper: 'band-paper',
};

/**
 * The class list for a section's own element.
 *
 * `defaultBackground` is whatever the component used before GP-04, so a section with
 * no stored properties renders byte-identically to the approved GP-02 design.
 */
export function sectionClass(
  presentation: SectionPresentation | undefined,
  defaultBackground: string,
  extra = '',
): string {
  const p = presentation ?? {};
  const background =
    p.background && p.background !== 'default' ? (BACKGROUND[p.background] ?? defaultBackground) : defaultBackground;
  const padding = PADDING[p.padding ?? 'default'] ?? 'section-y';

  // Device visibility is a display rule, not a data rule: the section is still in the
  // page and still in the document outline, so nothing is hidden from a screen reader
  // that a sighted visitor on the other device can see.
  const visibility = [p.hideOnMobile ? 'hidden md:block' : '', p.hideOnDesktop ? 'md:hidden' : '']
    .filter(Boolean)
    .join(' ');

  return [background, padding, visibility, extra].filter(Boolean).join(' ');
}

/**
 * For the sections that carry their vertical rhythm on the inner shell rather than on
 * the `<section>` element itself: the band and the device-visibility rule, without the
 * padding. Pair it with `shellPaddedClass`.
 */
export function sectionBandClass(
  presentation: SectionPresentation | undefined,
  defaultBackground: string,
  extra = '',
): string {
  const p = presentation ?? {};
  const background =
    p.background && p.background !== 'default' ? (BACKGROUND[p.background] ?? defaultBackground) : defaultBackground;
  const visibility = [p.hideOnMobile ? 'hidden md:block' : '', p.hideOnDesktop ? 'md:hidden' : '']
    .filter(Boolean)
    .join(' ');
  return [background, visibility, extra].filter(Boolean).join(' ');
}

/** Width and vertical rhythm together, for an inner shell that carries both. */
export function shellPaddedClass(presentation: SectionPresentation | undefined, extra = ''): string {
  return [shellClass(presentation), PADDING[presentation?.padding ?? 'default'] ?? 'section-y', extra]
    .filter(Boolean)
    .join(' ');
}

/** The content width inside a section. */
export function shellClass(presentation: SectionPresentation | undefined, extra = ''): string {
  const width = presentation?.width ?? 'default';
  const base = width === 'narrow' ? 'shell-narrow' : width === 'wide' ? 'shell-wide' : 'shell';
  return [base, extra].filter(Boolean).join(' ');
}

/**
 * A card grid's columns. `fallback` keeps each section's approved responsive behaviour
 * when the owner has not chosen a count.
 */
export function gridColumns(presentation: SectionPresentation | undefined, fallback: string): string {
  switch (presentation?.columns) {
    case 2:
      return 'sm:grid-cols-2';
    case 3:
      return 'sm:grid-cols-2 lg:grid-cols-3';
    case 4:
      return 'sm:grid-cols-2 lg:grid-cols-4';
    default:
      return fallback;
  }
}

/**
 * Heading text, with the owner's override taking precedence over the built-in wording.
 * An empty override is not an override — it falls back rather than blanking a heading.
 */
export function heading(
  presentation: SectionPresentation | undefined,
  builtIn: { kicker?: string; title: string; lead?: string },
): { kicker?: string; title: string; lead?: string; align: 'start' | 'center' } {
  const p = presentation ?? {};
  return {
    kicker: p.kicker?.trim() || builtIn.kicker,
    title: p.title?.trim() || builtIn.title,
    lead: p.lead?.trim() || builtIn.lead,
    align: p.align ?? 'start',
  };
}
