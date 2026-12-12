/**
 * Section masthead: the logo's three strokes, an optional numbered kicker, the title and
 * an optional lead.
 *
 * GP-02A: gained the `kicker` slot and a rule, so every section opens with the same
 * editorial masthead instead of a bare heading. `onDark` now resolves through the feature
 * band tokens rather than literal white, so a band heading is readable in both themes.
 *
 * GP-04: gained `level`. A section of the homepage is an `h2` under the hero's `h1`, and
 * that stays the default. A page whose whole subject is this one heading — a collection
 * or a detail page — passes `level={1}`, because a page with no `h1` leaves anyone
 * navigating by headings with no idea what the page is.
 */
export default function SectionHeading({
  title,
  lead,
  kicker,
  onDark = false,
  align = 'start',
  id,
  className = '',
  level = 2,
}: {
  title: string;
  lead?: string;
  kicker?: string;
  onDark?: boolean;
  align?: 'start' | 'center';
  id?: string;
  className?: string;
  level?: 1 | 2;
}) {
  const centered = align === 'center';
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <div
      data-reveal
      className={`max-w-2xl ${centered ? 'mx-auto text-center' : ''} ${className}`}
    >
      <div className={`flex items-center gap-3.5 ${centered ? 'justify-center' : ''}`}>
        <span aria-hidden className="fan">
          <i />
          <i />
          <i />
        </span>
        {kicker ? (
          <span
            className={`font-display text-step-xs font-semibold uppercase tracking-[0.18em] ${
              onDark ? 'band-muted' : 'text-muted'
            }`}
          >
            {kicker}
          </span>
        ) : null}
      </div>
      <Title
        id={id}
        className={`mt-4 text-step-2xl font-bold ${onDark ? 'band-text' : 'text-heading'}`}
      >
        {title}
      </Title>
      {lead ? (
        <p
          className={`mt-3.5 text-step-md leading-relaxed ${onDark ? 'band-muted' : 'text-muted'}`}
        >
          {lead}
        </p>
      ) : null}
    </div>
  );
}
