import { InlineMessage } from './feedback';

/**
 * GP-03 — the form system.
 *
 * Forms in this panel stay uncontrolled and post to a server action, exactly as the
 * existing screens do: that keeps validation, CSRF handling and the API contract where
 * they already are. What changes is the structure around the inputs — grouped sections
 * with their own heading and description, a consistent label/hint/error stack, and one
 * sticky action bar per form instead of a save button wherever it happened to land.
 *
 * Errors come from the server as a field map. The field renders `aria-invalid` and
 * wires `aria-describedby` to both the hint and the error, so a screen reader hears
 * why a field was rejected rather than just that it was.
 */

export type FieldErrors = Record<string, string | undefined>;

export function FormSection({
  title,
  description,
  children,
  aside,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="ad-card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-heading text-[1rem] font-semibold">{title}</h2>
          {description ? <p className="text-muted mt-1 max-w-2xl text-[0.87rem]">{description}</p> : null}
        </div>
        {aside}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function FormGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 1 | 2 | 3 }) {
  const klass = cols === 1 ? '' : cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return <div className={`grid gap-4 ${klass}`}>{children}</div>;
}

export function Field({
  label,
  name,
  children,
  hint,
  required,
  error,
  /** Shown instead of a required marker, for fields that are genuinely optional. */
  optionalNote,
}: {
  label: string;
  name: string;
  children: React.ReactNode;
  hint?: string;
  required?: boolean;
  error?: string;
  optionalNote?: boolean;
}) {
  return (
    <div>
      <label htmlFor={name} className="ad-label">
        {label}
        {required ? (
          <span aria-hidden="true" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
            {' '}
            *
          </span>
        ) : null}
        {required ? <span className="sr-only"> (required)</span> : null}
        {optionalNote && !required ? <span className="text-subtle font-normal"> (optional)</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${name}-hint`} className="text-muted mt-1 text-[0.82rem]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} className="mt-1 text-[0.82rem] font-medium" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The aria wiring a field's control needs. Spread it onto the input. */
export function fieldProps(name: string, opts: { hint?: boolean; error?: string; required?: boolean } = {}) {
  const described = [opts.hint ? `${name}-hint` : null, opts.error ? `${name}-error` : null].filter(Boolean);
  return {
    id: name,
    name,
    required: opts.required,
    'aria-invalid': opts.error ? (true as const) : undefined,
    'aria-describedby': described.length ? described.join(' ') : undefined,
  };
}

/**
 * The Bangla and English version of one piece of text, side by side.
 *
 * Side by side rather than behind tabs on purpose: the two have to be checked against
 * each other, and a tab hides half the comparison. Below `md` they stack.
 */
export function BilingualField({
  label,
  baseName,
  hint,
  required,
  errors,
  render,
}: {
  label: string;
  /** Produces `${baseName}_bn` and `${baseName}_en`. */
  baseName: string;
  hint?: string;
  required?: boolean;
  errors?: FieldErrors;
  render: (name: string, lang: 'bn' | 'en') => React.ReactNode;
}) {
  return (
    <fieldset>
      <legend className="ad-label">
        {label}
        {required ? (
          <span aria-hidden="true" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
            {' '}
            *
          </span>
        ) : null}
      </legend>
      {hint ? <p className="text-muted mb-2 text-[0.82rem]">{hint}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {(['bn', 'en'] as const).map((lang) => {
          const name = `${baseName}_${lang}`;
          const error = errors?.[name];
          return (
            <div key={lang}>
              <label htmlFor={name} className="text-subtle mb-1 block text-[0.78rem] font-semibold">
                {lang === 'bn' ? 'বাংলা (Bangla)' : 'English'}
              </label>
              {render(name, lang)}
              {error ? (
                <p id={`${name}-error`} className="mt-1 text-[0.8rem] font-medium" style={{ color: 'var(--rb-danger-text, #c4183c)' }}>
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function LangNote() {
  return (
    <InlineMessage tone="info">
      The website has a Bangla page and an English page. If you fill in only one language, that text is shown on
      both pages.
    </InlineMessage>
  );
}

export function Toggle({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        id={name}
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--rb-accent)]"
      />
      <span className="min-w-0">
        <span className="text-ink block text-[0.9rem] font-medium">{label}</span>
        {hint ? <span className="text-muted block text-[0.82rem]">{hint}</span> : null}
      </span>
    </label>
  );
}

/**
 * The single action bar for a form. Sticks to the bottom of the viewport so Save is
 * reachable on a long form without scrolling to the end.
 */
export function FormActions({
  submitLabel = 'Save changes',
  cancelHref,
  children,
}: {
  submitLabel?: string;
  cancelHref?: string;
  /** Extra actions, e.g. Delete, placed on the left. */
  children?: React.ReactNode;
}) {
  return (
    // `ad-formbar` is the hook the screenshot evidence uses to pin the bar in place:
    // a full-page capture stretches the viewport, which leaves a sticky element
    // rendered in the middle of the image over content it never covers in a browser.
    <div className="ad-card ad-formbar sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 p-3">
      <div className="flex items-center gap-2">{children}</div>
      <div className="flex items-center gap-2">
        {cancelHref ? (
          <a href={cancelHref} className="ad-btn ad-btn-ghost">
            Cancel
          </a>
        ) : null}
        <button type="submit" className="ad-btn ad-btn-primary">
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
