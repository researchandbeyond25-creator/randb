import { IconArrowRight, IconCheck, IconLink, IconPlay } from '@/components/icons';
import type { Cta, MediaRef } from '@/lib/content/types';

/**
 * GP-02B — shared primitives for the business sections.
 *
 * These exist so the product, project, case-study, industry and insight sections share
 * one CTA implementation, one media frame and one tag style, instead of each section
 * re-deriving them. Every one of them is data-driven: nothing here embeds a business
 * record, and each returns null rather than rendering an empty shell.
 */

// ---------------------------------------------------------------------------
// CTA
// ---------------------------------------------------------------------------

const CTA_CLASS: Record<NonNullable<Cta['variant']>, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost-band',
  // signal-600 rather than signal: the base accent fell to 4.49:1 on the lightest
  // stop of the band gradient. accent-strong is darker in light mode and lighter in
  // dark mode, so it clears AA on every surface the link is used on.
  link: 'group/link text-signal-600 hover:text-signal inline-flex min-h-11 items-center gap-2 font-semibold',
};

/**
 * Renders one call to action.
 *
 * A CTA with no `href` renders nothing. That is the rule that keeps non-functional
 * buttons off the public site: an intent the owner has not yet given a destination
 * simply does not appear, rather than appearing and doing nothing when clicked.
 */
export function CtaLink({ cta, className = '' }: { cta: Cta | null | undefined; className?: string }) {
  if (!cta?.href || !cta.label) return null;
  const variant = cta.variant ?? 'primary';
  const external = cta.external ?? /^https?:\/\//i.test(cta.href);

  return (
    <a
      href={cta.href}
      data-cta-intent={cta.intent}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={`${CTA_CLASS[variant]} ${className}`}
    >
      {cta.label}
      {variant === 'link' ? (
        <IconArrowRight size={16} className="transition-transform group-hover/link:translate-x-1" />
      ) : null}
      {external && variant !== 'link' ? <IconLink size={15} aria-hidden /> : null}
    </a>
  );
}

/** A row of CTAs. Drops any that have no destination; renders nothing if none survive. */
export function CtaRow({ ctas, className = '' }: { ctas: Cta[]; className?: string }) {
  const usable = ctas.filter((c) => c.href && c.label);
  if (usable.length === 0) return null;
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {usable.map((cta) => (
        <CtaLink key={`${cta.intent}-${cta.href}`} cta={cta} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

const FRAME_CLASS: Record<NonNullable<MediaRef['frame']>, string> = {
  none: 'rounded-xl',
  browser: 'rounded-xl',
  phone: 'rounded-[1.75rem]',
  tablet: 'rounded-2xl',
};

/**
 * A screenshot or illustration inside an optional device frame.
 *
 * Returns null when there is no media, so a card with no cover collapses cleanly
 * instead of leaving a grey box.
 *
 * GP-04A FIX-02: this renders a plain `img` with the renditions the Media Library
 * produced, rather than `next/image`.
 *
 * Every website image is now decoded, oriented, bounded, stripped of metadata and
 * re-encoded to WebP at upload, and smaller renditions are stored beside it. Handing
 * that to the Next image optimiser would have it fetch each already-optimised WebP
 * back through the authorised media route and re-encode it a second time — more work,
 * a second cache to keep on disk, and a dependency on the optimiser being available at
 * runtime on Hostinger. The renditions are already the right widths, so the browser is
 * given them directly and picks one with `sizes`.
 *
 * An asset with no renditions — an external reference, or one uploaded before this
 * change — renders from `src` alone, which is the correct single-candidate behaviour.
 */
export function MediaFrame({
  media,
  ratio = '16 / 10',
  stretch = false,
  className = '',
  sizes = '(min-width: 1024px) 40vw, 100vw',
  priority = false,
}: {
  media: MediaRef | null | undefined;
  ratio?: string;
  /**
   * Fill the parent's height instead of holding a ratio. Needed where the frame is a
   * grid item beside a text column: an aspect ratio combined with a full-height track
   * makes the figure wider than its track, and an `overflow-hidden` parent then clips
   * the neighbouring column out of sight.
   */
  stretch?: boolean;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  if (!media?.url) return null;
  const frame = media.frame ?? 'none';
  const alt = media.decorative ? '' : media.alt;

  return (
    <figure
      className={`border-line bg-surface-2 relative overflow-hidden border ${FRAME_CLASS[frame]} ${
        stretch ? 'h-full min-h-[16rem] w-full' : ''
      } ${className}`}
      style={stretch ? undefined : { aspectRatio: ratio }}
    >
      {frame === 'browser' ? (
        <span aria-hidden className="border-line bg-surface absolute inset-x-0 top-0 z-10 flex h-7 items-center gap-1.5 border-b px-3">
          <i className="h-2 w-2 rounded-full bg-[#ff5f57]" />
          <i className="h-2 w-2 rounded-full bg-[#febc2e]" />
          <i className="h-2 w-2 rounded-full bg-[#28c840]" />
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- The Media Library has
          already produced WebP at bounded dimensions plus the narrower renditions in
          `srcSet`, so `next/image` would re-fetch and re-encode an already-optimised
          file. See the note on this component. */}
      <img
        src={media.url}
        srcSet={media.srcset}
        sizes={media.srcset ? sizes : undefined}
        alt={alt}
        width={media.width}
        height={media.height}
        // The hero and the first card are above the fold; everything else is lazy. Both
        // halves matter: eager-loading a gallery costs a phone its whole data budget,
        // and lazy-loading the hero delays the largest paint on the page.
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        aria-hidden={media.decorative || undefined}
        className={`absolute inset-0 h-full w-full object-cover ${frame === 'browser' ? 'pt-7' : ''}`}
      />
    </figure>
  );
}

/** A play affordance over a video poster. The href must point at a real video. */
export function VideoBadge({ label }: { label: string }) {
  return (
    <span className="bg-surface/90 text-heading absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full shadow-lg backdrop-blur">
      <IconPlay size={20} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Tags, pills and fact lists
// ---------------------------------------------------------------------------

/** Technology tags. Labels only — never implies a partnership or certification. */
export function TagList({ tags, className = '' }: { tags: string[]; className?: string }) {
  if (tags.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`}>
      {tags.map((tag) => (
        <li
          key={tag}
          className="border-line text-muted rounded-full border px-2.5 py-1 text-[0.78rem] font-medium"
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}

/** A small status or category pill. */
export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'accent' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[0.78rem] font-semibold ${
        tone === 'accent' ? 'bg-accent-soft text-signal' : 'border-line text-muted border'
      }`}
    >
      {children}
    </span>
  );
}

/** A checked list of features, benefits or deliverables. */
export function CheckList({ items, className = '' }: { items: string[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={`space-y-2 ${className}`}>
      {items.map((item) => (
        <li key={item} className="text-ink flex gap-2.5 text-step-sm">
          <IconCheck size={13} strokeWidth={3} className="text-signal mt-1.5 shrink-0" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * Labelled outcome figures.
 *
 * `verified` controls the note beneath. Unverified figures are still shown but are
 * labelled as owner-reported, so the page never presents an unevidenced number as a
 * measured result.
 */
export function FactGrid({
  facts,
  verified,
  verifiedNote,
  unverifiedNote,
}: {
  facts: { label: string; value: string }[];
  verified: boolean;
  verifiedNote: string;
  unverifiedNote: string;
}) {
  if (facts.length === 0) return null;
  return (
    <div>
      <dl className="border-line grid gap-px overflow-hidden rounded-xl border sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="bg-surface px-5 py-4">
            <dt className="text-muted text-[0.8rem] font-medium uppercase tracking-wide">{fact.label}</dt>
            <dd className="text-heading mt-1 font-display text-step-lg font-bold">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted mt-2 text-[0.8rem]">{verified ? verifiedNote : unverifiedNote}</p>
    </div>
  );
}
