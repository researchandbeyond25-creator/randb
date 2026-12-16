'use client';

import { useEffect, useRef, useState } from 'react';
import { IconChat, IconCheck, IconClose, IconFile, IconSend, IconShield, IconUpload } from '@/components/icons';
import { formatBytes, localizeDigits } from '@/lib/format';
import { getDict, type Lang } from '@/lib/i18n';
import { TAG_EVENT } from '@/lib/marketing/browser';
import { ALLOWED_EXTENSIONS, BUDGET_RANGES, CONTACT_METHODS, MAX_FILES } from '@/lib/options';
import type { Conversion } from '@/lib/crm/capture';
import { intentHeadline, intentOf, interestKindLabel } from '@/lib/crm/intents';
import type { LandingService } from '@/lib/types';

type Props = {
  lang: Lang;
  services: LandingService[];
  whatsappUrl: string;
  campaign: string;
  maxUploadMb: number;
  whatsappAvailable: boolean;
  telegramAvailable: boolean;
  /**
   * GP-05: what the visitor came to do, and which record they were looking at — resolved
   * on the server before it reaches here. Omitted, the form behaves exactly as it did
   * before: one general consultation request.
   */
  conversion?: Conversion;
};

type Status = 'idle' | 'sending' | 'done';

export default function InquiryForm({
  lang,
  services,
  whatsappUrl,
  campaign,
  maxUploadMb,
  whatsappAvailable,
  telegramAvailable,
  conversion,
}: Props) {
  const t = getDict(lang).inquiry;
  const formRef = useRef<HTMLFormElement>(null);
  const serviceRef = useRef<HTMLSelectElement>(null);
  const focusFirstError = useRef(false);
  const submitting = useRef(false);
  const successHeading = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [refCode, setRefCode] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  // ---- GP-05 conversion context -------------------------------------------------
  //
  // One form, many calls to action. The intent decides the heading and which optional
  // fields are open; the record reference decides what the form says it is about and, for
  // a service, which option is preselected.
  const intent = conversion?.intent ?? 'consultation';
  const interest = conversion?.interest ?? null;
  const reveals = intentOf(intent).reveals;
  const asksBudget = reveals === 'budget' || intent === 'consultation';
  const asksTimeline = reveals === 'timeline';
  // A collapsed budget field still has to submit something the server accepts, so when
  // the question is not being asked it answers itself with "not sure yet" — which is the
  // truth for a visitor who was never shown it.
  const budgetDefault = asksBudget ? '' : 'not_sure';
  // A service reference preselects the service; a product, project or case study has no
  // matching option, so the form keeps "other" and names the record above the fields.
  const serviceDefault =
    interest?.kind === 'service' && services.some((s) => s.id === interest.id) ? String(interest.id) : '';

  // "Request This Service" links pre-select the service in this form.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-service-id]');
      if (!link) return;
      const select = serviceRef.current;
      if (!select) return;
      select.value = link.dataset.serviceId ?? '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      window.setTimeout(() => select.focus({ preventScroll: true }), 600);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // After the server returns field errors, move focus to the first field that needs fixing.
  useEffect(() => {
    if (!focusFirstError.current) return;
    focusFirstError.current = false;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    // Copy the files out now: the input is cleared right after this, which empties the browser's own list.
    const picked = Array.from(incoming);
    setFiles((current) => [...current, ...picked].slice(0, MAX_FILES));
    setErrors((e) => ({ ...e, files: '' }));
  };

  const removeFile = (index: number) => setFiles((current) => current.filter((_, i) => i !== index));

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || status === 'done') return;
    submitting.current = true;
    setStatus('sending');
    setErrors({});
    setMessage('');

    const data = new FormData(event.currentTarget);
    data.delete('files');
    files.forEach((file) => data.append('files', file));
    // The path the visitor was on, for attribution. Sent as the path only; the server
    // discards any query string on it, and it is never used to build a link.
    data.set('landing_path', window.location.pathname);

    try {
      const response = await fetch(`/api/inquiries?lang=${lang}${campaign ? `&${campaign.slice(1)}` : ''}`, { method: 'POST', body: data });
      const result = (await response.json()) as {
        ok: boolean;
        ref?: string;
        message?: string;
        errors?: Record<string, string>;
        /** Present only when marketing permission is in force. See the inquiry route. */
        leadEvent?: string | null;
      };
      if (!response.ok || !result.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.message ?? t.errorGeneric);
        setStatus('idle');
        focusFirstError.current = true;
        return;
      }
      setRefCode(result.ref ?? '');
      setStatus('done');

      /**
       * GP-06.3 — tell the advertising runtime that a lead exists.
       *
       * The server decides whether there is an id to tell it about: no marketing
       * permission, no id, nothing dispatched. The id is the same one the Conversions API
       * delivery carries, so the two surfaces deduplicate. This is an in-page event; the
       * runtime applies its own per-destination permission before anything is sent.
       */
      if (result.leadEvent) {
        try {
          window.dispatchEvent(
            new CustomEvent(TAG_EVENT, {
              detail: { name: 'lead_created', id: result.leadEvent, props: { locale: lang } },
            }),
          );
        } catch {
          // A browser without CustomEvent still got its inquiry saved.
        }
      }
      formRef.current?.reset();
      setFiles([]);
    } catch {
      setMessage(t.errorNetwork);
      setStatus('idle');
    } finally {
      submitting.current = false;
    }
  }

  useEffect(() => {
    if (status === 'done') successHeading.current?.focus();
  }, [status]);

  const invalid = (field: string) => (errors[field] ? { 'aria-invalid': true as const, 'aria-describedby': `${field}-error` } : {});
  const required = <span aria-hidden="true" className="text-danger">*</span>;

  return (
    <section id="inquiry" aria-labelledby="inquiry-heading" className="dark-band">
      <div aria-hidden className="grid-lines" />
      <div aria-hidden className="aurora -left-40 top-10 h-[26rem] w-[26rem] bg-brand-blue !opacity-45" />
      <div aria-hidden className="aurora -bottom-40 right-0 h-[22rem] w-[22rem] bg-brand-violet !opacity-40" style={{ animationDelay: '-8s' }} />

      <div className="shell section-y grid gap-12 lg:grid-cols-[0.82fr_1.18fr]">
        <div data-reveal="left" className="lg:sticky lg:top-28 lg:self-start lg:pr-6">
          <div className="flex items-center gap-3.5">
            <span aria-hidden className="fan">
              <i />
              <i />
              <i />
            </span>
            <span className="band-muted font-display text-step-xs font-semibold uppercase tracking-[0.18em]">
              {t.kicker}
            </span>
          </div>
          <h2 id="inquiry-heading" className="band-text mt-4 text-step-2xl font-bold">
            {t.title}
          </h2>
          <p className="band-muted mt-4 text-step-md leading-relaxed">{t.lead}</p>

          <ul className="band-muted band-line mt-8 space-y-4 border-t pt-7 text-step-sm">
            {maxUploadMb > 0 && <li className="flex gap-3">
              <IconShield size={20} className="mt-0.5 shrink-0 text-brand-cyan" />
              {t.pointFiles}
            </li>}
            <li className="flex gap-3">
              <IconCheck size={20} className="mt-0.5 shrink-0 text-brand-cyan" />
              {t.pointRef}
            </li>
          </ul>

          {whatsappUrl && (
            <div className="band-chip mt-8 rounded-2xl p-5 backdrop-blur">
              <p className="band-muted text-step-sm">{t.whatsappPrompt}</p>
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost-band mt-3 w-full !py-2.5 sm:w-auto">
                <IconChat size={19} />
                {t.whatsappCta}
              </a>
            </div>
          )}
        </div>

        <div data-reveal="right" className="border-line bg-surface text-ink rounded-3xl border p-6 sm:p-8 lg:p-9" style={{ boxShadow: 'var(--rb-band-shadow)' }}>
          {status === 'done' ? (
            <div className="hero-pop py-8 text-center" role="status">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand-cyan via-brand-blue to-brand-violet text-white">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="check-draw" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <h3 ref={successHeading} tabIndex={-1} className="mt-5 font-display text-[1.35rem] font-semibold text-heading">{t.successTitle}</h3>
              <p className="mt-4 text-sm text-muted">{t.successRef}</p>
              <p className="mt-1 font-display text-[1.5rem] font-bold tracking-wide text-heading">{refCode}</p>
              <p className="mx-auto mt-4 max-w-sm text-muted">{t.successBody}</p>
              <button type="button" className="btn-outline mt-7" onClick={() => setStatus('idle')}>
                {t.again}
              </button>
            </div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} aria-busy={status === 'sending'} noValidate>
              {/* GP-05: what this request is, and what it is about. Shown so the visitor
                  can see the context was carried over, and so a wrong one is obvious. */}
              {(intent !== 'consultation' || interest) && (
                <div className="mb-5 rounded-xl border border-line bg-surface-2 px-4 py-3">
                  <p className="font-display text-[0.95rem] font-semibold text-heading">
                    {intentHeadline(intent, lang)}
                  </p>
                  {interest && (
                    <p className="mt-0.5 text-sm text-muted">
                      {interestKindLabel(interest.kind)}: <span className="text-ink font-medium">{interest.title}</span>
                    </p>
                  )}
                </div>
              )}

              <p className="mb-4 text-sm text-muted">{lang === 'bn' ? '* চিহ্নিত তথ্যগুলো আবশ্যক।' : 'Fields marked * are required.'}</p>
              <input type="hidden" name="lang" value={lang} />
              <input type="hidden" name="intent" value={intent} />
              {interest && <input type="hidden" name="interest" value={`${interest.kind}:${interest.id}`} />}

              {message && (
                <p role="alert" className="mb-5 rounded-lg bg-danger-soft px-4 py-3 text-[0.95rem] text-danger">
                  {message}
                </p>
              )}

              {/* honeypot — hidden from people, filled by bots */}
              <div className="absolute left-[-9999px]" aria-hidden>
                <label htmlFor="website">Website</label>
                <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
              </div>

              <fieldset className="min-w-0">
                <legend className="field-group-legend">{t.groupContact}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="field-label">
                    {t.name} {required}
                  </label>
                  <input id="name" name="name" type="text" required autoComplete="name" className="field-input" {...invalid('name')} />
                  {errors.name && <p id="name-error" className="field-error">{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor="email" className="field-label">
                    {t.email} {required}
                  </label>
                  <input id="email" name="email" type="email" required autoComplete="email" className="field-input" {...invalid('email')} />
                  {errors.email && <p id="email-error" className="field-error">{errors.email}</p>}
                </div>

                <div>
                  <label htmlFor="phone" className="field-label">
                    {t.phone} {required}
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    required
                    inputMode="tel"
                    autoComplete="tel"
                    className="field-input"
                    {...invalid('phone')}
                  />
                  {errors.phone && <p id="phone-error" className="field-error">{errors.phone}</p>}
                </div>

                <div>
                  <label htmlFor="contact_method" className="field-label">
                    {t.contactMethod} {required}
                  </label>
                  <select id="contact_method" name="contact_method" required className="field-input" defaultValue="email" {...invalid('contact_method')}>
                    {CONTACT_METHODS.filter(({ value }) =>
                      (value !== 'whatsapp' || whatsappAvailable) && (value !== 'telegram' || telegramAvailable),
                    ).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option[lang]}
                      </option>
                    ))}
                  </select>
                  {errors.contact_method && <p id="contact_method-error" className="field-error">{errors.contact_method}</p>}
                </div>

                </div>
              </fieldset>

              <fieldset className="mt-7 min-w-0">
                <legend className="field-group-legend">{t.groupProject}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="service" className="field-label">
                    {t.service} {required}
                  </label>
                  <select id="service" name="service" ref={serviceRef} required className="field-input" defaultValue={serviceDefault} {...invalid('service')}>
                    <option value="" disabled>
                      {t.servicePlaceholder}
                    </option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.title}
                      </option>
                    ))}
                    <option value="other">{t.serviceOther}</option>
                  </select>
                  {errors.service && <p id="service-error" className="field-error">{errors.service}</p>}
                </div>

                {/* GP-05 progressive disclosure.
                    Budget and date are asked outright when the intent is about scoping
                    paid work, and tucked into one expandable row otherwise — a visitor
                    asking to see a product demo should not meet a budget question first.
                    The fields stay in the DOM either way, so nothing about validation or
                    the submitted shape changes with the intent; only what is visible
                    does. The initial request must stay an initial request: the real
                    qualification happens in the panel, with the owner, afterwards. */}
                {asksBudget || asksTimeline ? (
                  <>
                    <div>
                      <label htmlFor="budget_range" className="field-label">
                        {t.budget} {required}
                      </label>
                      <select id="budget_range" name="budget_range" required className="field-input" defaultValue={budgetDefault} {...invalid('budget_range')}>
                        <option value="" disabled>
                          {t.budgetPlaceholder}
                        </option>
                        {BUDGET_RANGES.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option[lang]}
                          </option>
                        ))}
                      </select>
                      {errors.budget_range && <p id="budget_range-error" className="field-error">{errors.budget_range}</p>}
                    </div>

                    <div>
                      <label htmlFor="deadline" className="field-label">
                        {t.deadline}
                      </label>
                      <input id="deadline" name="deadline" type="date" className="field-input" {...invalid('deadline')} />
                      {errors.deadline && <p id="deadline-error" className="field-error">{errors.deadline}</p>}
                    </div>

                    {asksTimeline && (
                      <div className="sm:col-span-2">
                        <label htmlFor="expected_timeline" className="field-label">
                          {lang === 'bn' ? 'কত সময়ের মধ্যে দরকার? (ঐচ্ছিক)' : 'How soon do you need it? (optional)'}
                        </label>
                        <input
                          id="expected_timeline"
                          name="expected_timeline"
                          type="text"
                          maxLength={120}
                          className="field-input"
                          placeholder={lang === 'bn' ? 'যেমন: ৩ সপ্তাহের মধ্যে' : 'e.g. within three weeks'}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <details className="sm:col-span-2 rounded-lg border border-line bg-surface-2 px-4 py-3">
                    <summary className="cursor-pointer text-[0.92rem] font-medium text-ink">
                      {lang === 'bn' ? 'বাজেট ও সময়সীমা যোগ করুন (ঐচ্ছিক)' : 'Add a budget and a date (optional)'}
                    </summary>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="budget_range" className="field-label">
                          {t.budget}
                        </label>
                        <select id="budget_range" name="budget_range" className="field-input" defaultValue={budgetDefault} {...invalid('budget_range')}>
                          {BUDGET_RANGES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option[lang]}
                            </option>
                          ))}
                        </select>
                        {errors.budget_range && <p id="budget_range-error" className="field-error">{errors.budget_range}</p>}
                      </div>
                      <div>
                        <label htmlFor="deadline" className="field-label">
                          {t.deadline}
                        </label>
                        <input id="deadline" name="deadline" type="date" className="field-input" {...invalid('deadline')} />
                        {errors.deadline && <p id="deadline-error" className="field-error">{errors.deadline}</p>}
                      </div>
                    </div>
                  </details>
                )}

                <div className="sm:col-span-2">
                  <label htmlFor="description" className="field-label">
                    {t.description} {required}
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    required
                    rows={5}
                    className="field-input resize-y"
                    placeholder={t.descriptionPlaceholder}
                    {...invalid('description')}
                  />
                  {errors.description && <p id="description-error" className="field-error">{errors.description}</p>}
                </div>

                {maxUploadMb > 0 && <div className="sm:col-span-2">
                  <span className="field-label">{t.files}</span>
                  <label
                    htmlFor="files"
                    className="group flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line bg-surface-2 px-4 py-4 transition-colors hover:border-signal"
                  >
                    <IconUpload size={22} className="shrink-0 text-signal transition-transform duration-300 group-hover:-translate-y-0.5" />
                    <span className="text-[0.92rem] text-muted">
                      {t.filesHint(localizeDigits(MAX_FILES, lang), localizeDigits(maxUploadMb, lang))}
                    </span>
                  </label>
                  <input
                    id="files"
                    name="files"
                    type="file"
                    multiple
                    className="sr-only"
                    accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(',')}
                    onChange={(event) => {
                      addFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  {errors.files && <p className="field-error">{errors.files}</p>}

                  {files.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {files.map((file, index) => (
                        <li key={`${file.name}-${index}`} className="hero-rise flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                          <IconFile size={17} className="shrink-0 text-muted" />
                          <span className="min-w-0 flex-1 truncate">{file.name}</span>
                          <span className="shrink-0 text-muted">{formatBytes(file.size)}</span>
                          <button
                            type="button"
                            onClick={() => removeFile(index)}
                            aria-label={t.removeFile(file.name)}
                            className="shrink-0 rounded p-1 text-muted hover:bg-surface hover:text-danger"
                          >
                            <IconClose size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>}
                </div>
              </fieldset>

              <button type="submit" className="btn-primary mt-8 w-full" disabled={status === 'sending'}>
                {status === 'sending' ? (
                  <span aria-hidden className="spinner block h-[18px] w-[18px] rounded-full border-2 border-navy-950/30 border-t-navy-950" />
                ) : (
                  <IconSend size={19} />
                )}
                {status === 'sending' ? t.sending : t.submit}
              </button>
              <p className="mt-3 text-center text-sm text-muted">{t.note}</p>
              <p className="mt-2 text-center text-sm text-muted">
                <a className="underline" href={`${lang === 'en' ? '/en' : ''}/privacy${campaign}`}>
                  {lang === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
                </a>
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
