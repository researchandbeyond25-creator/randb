'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getDict, type Lang } from '@/lib/i18n';

/**
 * The consent interface.
 *
 * It loads its own state from /api/consent after the page has rendered rather than being
 * server-rendered into the markup. Two reasons, in order of importance:
 *
 *   1. Nothing optional can run before the answer arrives, because until it arrives there
 *      is no state in which anything is permitted. The unresolved state is not a brief
 *      window of permission; it is the state in which the tracker has not been told
 *      anything, and the tracker in GP-06.2 starts only on a 'resolved' event.
 *   2. Reading the cookie on the server would make every public page dynamic, and the
 *      site would get slower for everyone in order to show a banner to the few who have
 *      not answered.
 *
 * Deliberate choices about how it asks:
 *
 *   * "Allow everything" and "Allow nothing optional" are the same size, the same weight
 *     and the same distance from the reader's hand. Refusing is one click, exactly as
 *     accepting is.
 *   * Neither optional switch starts on. There is no pre-ticked box in this component and
 *     no code path that produces one.
 *   * The banner is a region, not a modal. There is no overlay, nothing behind it is
 *     inert, and the page can be read, navigated and submitted with it open. Not
 *     answering is a legitimate thing for a visitor to do.
 *   * Closing the banner is not consent. There is no dismiss control that leaves the
 *     question unanswered while hiding it — the only ways out are a decision or ignoring
 *     it.
 */

type Decisions = { analytics: boolean; marketing: boolean };
type Status = 'unresolved' | 'resolved' | 'stale';

type PolicyCopy = {
  headline: string;
  body: string;
  privacyPath: string;
  cookiePath: string;
  categories: Record<string, { title: string; body: string }>;
};

type ConsentResponse = {
  ok: boolean;
  status: Status;
  analytics: boolean;
  marketing: boolean;
  policy: PolicyCopy | null;
};

/** Broadcast so the analytics loader can start, stop, or never start. */
export const CONSENT_EVENT = 'rb:consent';
/** Dispatched by the footer control to reopen the preferences. */
export const CONSENT_OPEN_EVENT = 'rb:consent-open';

function announce(status: Status, decisions: Decisions) {
  window.dispatchEvent(
    new CustomEvent(CONSENT_EVENT, { detail: { status, ...decisions } }),
  );
}

export default function ConsentBanner({ lang }: { lang: Lang }) {
  const t = getDict(lang).consent;
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<Status>('unresolved');
  const [policy, setPolicy] = useState<PolicyCopy | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  // Starts denied, always. Nothing in this component sets an optional category to true
  // except a person clicking.
  const [choice, setChoice] = useState<Decisions>({ analytics: false, marketing: false });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/consent?lang=${lang}`, { cache: 'no-store' });
      const data = (await response.json()) as ConsentResponse;
      if (!data?.ok) return;
      setPolicy(data.policy);
      setStatus(data.status);
      // The current decision is what the switches show when the visitor reopens the
      // dialog. For an unresolved or stale state both stay off.
      if (data.status === 'resolved') {
        setChoice({ analytics: data.analytics, marketing: data.marketing });
      }
      announce(data.status, { analytics: data.analytics, marketing: data.marketing });
    } catch {
      // A consent interface that cannot reach the server shows nothing and permits
      // nothing. Failing closed is the only safe direction here.
    } finally {
      setLoaded(true);
    }
  }, [lang]);

  useEffect(() => {
    // Subscribing to an external system — the server's view of this request's consent — is
    // exactly what an effect is for. The lint rule sees `load` as a setState call in the
    // effect body because it cannot follow the await inside it; the state is in fact set in
    // the fetch's continuation, after a round trip.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Reopening from the footer, and from any other tab: the storage event fires when the
  // decision changes elsewhere, so two open tabs cannot end up enforcing different
  // answers.
  useEffect(() => {
    const onOpen = (event: Event) => {
      openerRef.current = (event as CustomEvent).detail?.opener ?? (document.activeElement as HTMLElement);
      setMessage('');
      setError('');
      setOpen(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  // Escape closes the dialog, and focus returns to whatever opened it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
      if (event.key === 'Tab') trapFocus(event);
    };
    document.addEventListener('keydown', onKey, true);
    // Focus the dialog itself rather than its first button, so a screen reader reads the
    // heading and the explanation before it reads a control.
    dialogRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  function trapFocus(event: KeyboardEvent) {
    const root = dialogRef.current;
    if (!root) return;
    const focusable = root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function close() {
    setOpen(false);
    openerRef.current?.focus();
  }

  async function save(decisions: Decisions, source: string) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...decisions, source, locale: lang }),
      });
      const data = (await response.json()) as { ok: boolean };
      if (!response.ok || !data?.ok) {
        setError(t.failed);
        return;
      }
      setStatus('resolved');
      setChoice(decisions);
      setMessage(decisions.analytics || decisions.marketing ? t.saved : t.withdrawn);
      announce('resolved', decisions);
      if (open) close();
    } catch {
      setError(t.failed);
    } finally {
      setSaving(false);
    }
  }

  const needsAsking = loaded && policy !== null && status !== 'resolved';

  return (
    <>
      {needsAsking && (
        <section
          role="region"
          aria-label={t.region}
          className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface text-ink shadow-[0_-8px_30px_-12px_rgb(0_0_0/0.35)]"
        >
          <div className="shell flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-step-base font-semibold">{policy?.headline}</h2>
              <p className="mt-1 max-w-2xl text-step-sm leading-relaxed text-muted">{policy?.body}</p>
              {status === 'stale' && <p className="mt-1 text-step-xs text-subtle">{t.updateNotice}</p>}
              <p className="mt-2 flex flex-wrap gap-x-5 text-step-xs">
                <a className={legalLink} href={localized(policy?.privacyPath, lang)}>
                  {t.privacyLink}
                </a>
                <a className={legalLink} href={localized(policy?.cookiePath, lang)}>
                  {t.cookieLink}
                </a>
              </p>
              {error && <p className="mt-2 text-step-xs text-danger">{error}</p>}
            </div>
            {/* Three controls of equal weight. Accepting is not easier than refusing. */}
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <button type="button" className={choiceButton} disabled={saving} onClick={() => save({ analytics: true, marketing: true }, 'banner_accept_all')}>
                {t.acceptAll}
              </button>
              <button type="button" className={choiceButton} disabled={saving} onClick={() => save({ analytics: false, marketing: false }, 'banner_reject_all')}>
                {t.rejectAll}
              </button>
              <button
                type="button"
                className={choiceButton}
                disabled={saving}
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  setOpen(true);
                }}
              >
                {t.customize}
              </button>
            </div>
          </div>
        </section>
      )}

      {open && policy && (
        <div className="fixed inset-0 z-60 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rb-consent-title"
            aria-describedby="rb-consent-lead"
            tabIndex={-1}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-6 text-ink shadow-2xl outline-none sm:rounded-2xl"
          >
            <h2 id="rb-consent-title" className="font-display text-step-lg font-semibold">
              {t.dialogTitle}
            </h2>
            <p id="rb-consent-lead" className="mt-2 text-step-sm leading-relaxed text-muted">
              {t.dialogLead}
            </p>

            <ul className="mt-5 space-y-4">
              <li className="rounded-xl border border-line p-4">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-step-sm font-semibold">
                    {policy.categories.strictly_necessary?.title}
                  </h3>
                  <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-step-xs text-muted">
                    {t.alwaysOn}
                  </span>
                </div>
                <p className="mt-1.5 text-step-xs leading-relaxed text-muted">
                  {policy.categories.strictly_necessary?.body}
                </p>
              </li>

              {(['analytics', 'marketing'] as const).map((category) => (
                <li key={category} className="rounded-xl border border-line p-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0 accent-brand-orange"
                      checked={choice[category]}
                      onChange={(event) => setChoice((current) => ({ ...current, [category]: event.target.checked }))}
                    />
                    <span className="min-w-0">
                      <span className="block text-step-sm font-semibold">{policy.categories[category]?.title}</span>
                      <span className="mt-1 block text-step-xs leading-relaxed text-muted">
                        {policy.categories[category]?.body}
                      </span>
                      <span className="mt-1 block text-step-xs text-subtle">{t.optionalNote}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>

            {error && <p className="mt-4 text-step-xs text-danger">{error}</p>}

            <div className="mt-6 flex flex-wrap gap-2.5">
              <button type="button" className="btn-primary" disabled={saving} onClick={() => save(choice, 'banner_save')}>
                {t.save}
              </button>
              <button type="button" className={dialogSecondary} disabled={saving} onClick={() => save({ analytics: true, marketing: true }, 'banner_accept_all')}>
                {t.acceptAll}
              </button>
              <button type="button" className={dialogSecondary} disabled={saving} onClick={() => save({ analytics: false, marketing: false }, 'banner_reject_all')}>
                {t.rejectAll}
              </button>
              <button type="button" className={dialogSecondary} onClick={close}>
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved and withdrawn messages are announced rather than shown in a banner that
          would cover the page a visitor has just asked to be left alone with. */}
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </>
  );
}

/**
 * The footer control. Separate so the footer, which is a server component, can place it
 * without becoming one.
 */
export function ConsentPreferencesButton({ label, className }: { label: string; className?: string }) {
  /**
   * Disabled until this component has mounted, deliberately.
   *
   * The button is rendered in the server's HTML, but the only thing that answers its event
   * is a listener the banner registers after hydration. A click in the window between the
   * two does nothing at all — no dialog, no message, no indication that the visitor's
   * withdrawal request was dropped. Found by the GP-07 acceptance run, where a click landed
   * in that window and the preferences never opened.
   *
   * A disabled control is the honest state: it does not invite a click it cannot honour,
   * and it becomes available the moment the dialog can actually open.
   */
  // `useSyncExternalStore` is the hydration-safe way to ask "am I on the client yet":
  // the server snapshot is false, the client snapshot is true, and nothing is set inside
  // an effect.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  return (
    <button
      type="button"
      className={className}
      disabled={!ready}
      aria-disabled={!ready}
      onClick={(event) => {
        window.dispatchEvent(
          new CustomEvent(CONSENT_OPEN_EVENT, { detail: { opener: event.currentTarget } }),
        );
      }}
    >
      {label}
    </button>
  );
}

/**
 * One class for all three banner controls.
 *
 * Not a styling shortcut — it is the requirement. Accept, reject and customise share the
 * same border, padding, type size and weight, so none of them reads as the expected
 * answer. Anything that made "allow everything" the obvious button would be a dark
 * pattern with a stylesheet in front of it.
 */
const choiceButton =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-line-strong px-5 text-step-sm font-semibold text-ink transition-colors duration-200 hover:bg-surface-2 disabled:opacity-60';
const dialogSecondary = choiceButton;
const legalLink = 'inline-flex min-h-9 items-center text-muted underline transition-colors hover:text-ink';

/** Bangla lives at the site root and English under /en; a policy path is stored once. */
function localized(path: string | undefined, lang: Lang): string {
  if (!path) return lang === 'en' ? '/en' : '/';
  return lang === 'en' ? `/en${path}` : path;
}
