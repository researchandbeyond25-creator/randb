'use client';

import { useCallback, useId, useMemo, useState } from 'react';
import {
  ANCHOR_SECTIONS,
  DETAIL_ROUTES,
  STATIC_PAGES,
  describeDestination,
  destinationHref,
  encodeDestination,
  validateDestination,
  type Destination,
  type DetailEntity,
} from '@/lib/content/destinations';
import { IconExternal, IconInfo } from '../icons';
import { InlineMessage } from './feedback';

/**
 * GP-03 — choosing where a call to action points.
 *
 * The owner picks a kind, then a target. Typing a raw URL is possible only under
 * "External website", and only after it passes validateExternalUrl — so an unsafe
 * scheme cannot be stored even by pasting.
 *
 * Kinds whose public routes do not exist are not offered at all. Products, projects,
 * case studies and insights are listed in the GP-02B architecture but have no detail
 * route yet, so DETAIL_ROUTES hides them here with a note explaining why, rather than
 * presenting a choice that would produce a 404.
 *
 * The chosen destination is written to a hidden input as JSON, so the surrounding form
 * keeps posting to its existing server action with no change to how it submits.
 */

type Kind = Destination['kind'];

const KINDS: { kind: Kind; label: string; help: string }[] = [
  { kind: 'none', label: 'No link', help: 'The button is shown as plain text.' },
  { kind: 'consultation', label: 'Consultation form', help: 'Scrolls to the form on the homepage.' },
  { kind: 'anchor', label: 'Homepage section', help: 'Scrolls to a section of the homepage.' },
  { kind: 'page', label: 'Website page', help: 'An existing page, in the reader’s language.' },
  { kind: 'service', label: 'Service', help: 'Highlights a service in the services section.' },
  { kind: 'whatsapp', label: 'WhatsApp', help: 'Opens a chat, optionally with a first message.' },
  { kind: 'external', label: 'External website', help: 'An https, mailto or tel address.' },
];

export default function DestinationPicker({
  name,
  value,
  services = [],
  label = 'Button destination',
  hint,
}: {
  /** The hidden input's name; the form receives JSON under this key. */
  name: string;
  value?: Destination;
  /** Published services, for the "Service" kind. */
  services?: { id: number; title: string }[];
  label?: string;
  hint?: string;
}) {
  const [destination, setDestination] = useState<Destination>(value ?? { kind: 'none' });
  const [externalText, setExternalText] = useState(value?.kind === 'external' ? value.url : '');
  const [phoneText, setPhoneText] = useState(value?.kind === 'whatsapp' ? value.phone : '');
  const [messageText, setMessageText] = useState(
    value?.kind === 'whatsapp' ? (value.message ?? '') : '',
  );
  const baseId = useId();

  const check = useMemo(() => validateDestination(destination), [destination]);
  const previewBn = destinationHref(destination, 'bn');
  const previewEn = destinationHref(destination, 'en');

  const onKindChange = useCallback(
    (kind: Kind) => {
      switch (kind) {
        case 'none':
        case 'consultation':
          setDestination({ kind });
          break;
        case 'anchor':
          setDestination({ kind, section: ANCHOR_SECTIONS[0].section });
          break;
        case 'page':
          setDestination({ kind, path: STATIC_PAGES[0].path });
          break;
        case 'service':
          setDestination({ kind, id: services[0]?.id ?? 0 });
          break;
        case 'external':
          setDestination({ kind, url: externalText });
          break;
        case 'whatsapp':
          setDestination({ kind, phone: phoneText, message: messageText || undefined });
          break;
        default:
          setDestination({ kind: 'none' });
      }
    },
    [services, externalText, phoneText, messageText],
  );

  const unavailable = (Object.keys(DETAIL_ROUTES) as DetailEntity[]).filter((e) => !DETAIL_ROUTES[e]);

  return (
    <fieldset className="ad-card p-4">
      <legend className="ad-label px-1">{label}</legend>
      {hint ? <p className="text-muted mb-3 text-[0.84rem]">{hint}</p> : null}

      {/* What the form actually posts. Invalid choices post "no link" rather than a
          broken href, so a half-finished edit cannot publish a dead button. */}
      <input type="hidden" name={name} value={encodeDestination(check.ok ? destination : { kind: 'none' })} />

      <div className="grid gap-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
        <div>
          <label htmlFor={`${baseId}-kind`} className="text-subtle mb-1 block text-[0.78rem] font-semibold">
            Link type
          </label>
          <select
            id={`${baseId}-kind`}
            className="ad-input"
            value={destination.kind}
            onChange={(e) => onKindChange(e.target.value as Kind)}
          >
            {KINDS.map((option) => (
              <option key={option.kind} value={option.kind}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="text-muted mt-1 text-[0.8rem]">
            {KINDS.find((k) => k.kind === destination.kind)?.help}
          </p>
        </div>

        <div className="min-w-0">
          {destination.kind === 'anchor' ? (
            <Labelled id={`${baseId}-section`} label="Section">
              <select
                id={`${baseId}-section`}
                className="ad-input"
                value={destination.section}
                onChange={(e) => setDestination({ kind: 'anchor', section: e.target.value as never })}
              >
                {ANCHOR_SECTIONS.map((a) => (
                  <option key={a.section} value={a.section}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Labelled>
          ) : null}

          {destination.kind === 'page' ? (
            <Labelled id={`${baseId}-page`} label="Page">
              <select
                id={`${baseId}-page`}
                className="ad-input"
                value={destination.path}
                onChange={(e) => setDestination({ kind: 'page', path: e.target.value })}
              >
                {STATIC_PAGES.map((p) => (
                  <option key={p.path} value={p.path}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Labelled>
          ) : null}

          {destination.kind === 'service' ? (
            services.length > 0 ? (
              <Labelled id={`${baseId}-service`} label="Service">
                <select
                  id={`${baseId}-service`}
                  className="ad-input"
                  value={destination.id}
                  onChange={(e) => setDestination({ kind: 'service', id: Number(e.target.value) })}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </Labelled>
            ) : (
              <InlineMessage tone="warning">
                There are no published services to link to yet. Add one under Services first.
              </InlineMessage>
            )
          ) : null}

          {destination.kind === 'external' ? (
            <Labelled id={`${baseId}-url`} label="Web address">
              <input
                id={`${baseId}-url`}
                type="url"
                inputMode="url"
                className="ad-input"
                placeholder="https://example.com/page"
                value={externalText}
                aria-invalid={!check.ok || undefined}
                onChange={(e) => {
                  setExternalText(e.target.value);
                  setDestination({ kind: 'external', url: e.target.value });
                }}
              />
            </Labelled>
          ) : null}

          {destination.kind === 'whatsapp' ? (
            <div className="space-y-3">
              <Labelled id={`${baseId}-phone`} label="WhatsApp number (with country code)">
                <input
                  id={`${baseId}-phone`}
                  type="tel"
                  inputMode="tel"
                  className="ad-input"
                  placeholder="+880 1700 000000"
                  value={phoneText}
                  aria-invalid={!check.ok || undefined}
                  onChange={(e) => {
                    setPhoneText(e.target.value);
                    setDestination({ kind: 'whatsapp', phone: e.target.value, message: messageText || undefined });
                  }}
                />
              </Labelled>
              <Labelled id={`${baseId}-msg`} label="First message (optional)">
                <input
                  id={`${baseId}-msg`}
                  className="ad-input"
                  placeholder="Hello, I would like to discuss a project."
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    setDestination({ kind: 'whatsapp', phone: phoneText, message: e.target.value || undefined });
                  }}
                />
              </Labelled>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {!check.ok ? (
          <InlineMessage tone="danger">{check.error}</InlineMessage>
        ) : destination.kind !== 'none' ? (
          <p className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.82rem]">
            <span className="font-semibold">{describeDestination(destination)}</span>
            <span className="inline-flex items-center gap-1">
              {previewBn ? <code className="ad-code">{previewBn}</code> : null}
              {previewEn && previewEn !== previewBn ? <code className="ad-code">{previewEn}</code> : null}
              {previewBn?.startsWith('http') ? <IconExternal size={12} /> : null}
            </span>
          </p>
        ) : null}

        {unavailable.length > 0 ? (
          <p className="text-subtle flex items-start gap-1.5 text-[0.8rem]">
            <IconInfo size={13} className="mt-0.5 shrink-0" />
            <span>
              Product, project, case study and insight pages are not links yet — those sections appear on the
              homepage only. They will become destinations here when their pages are built.
            </span>
          </p>
        ) : null}
      </div>
    </fieldset>
  );
}

function Labelled({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-subtle mb-1 block text-[0.78rem] font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}
