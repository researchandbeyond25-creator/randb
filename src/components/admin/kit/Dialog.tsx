'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * GP-03 — modal dialog with real focus management.
 *
 * On open, focus moves into the dialog and is trapped there; Tab and Shift+Tab cycle
 * the focusable children, Escape closes, and on close focus returns to the element
 * that opened it. Background scroll is locked. Without all four, a keyboard user can
 * tab into the page behind the dialog and lose their place.
 */

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  width?: 'sm' | 'md' | 'lg';
}) {
  const panel = useRef<HTMLDivElement>(null);
  const restoreTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;

    restoreTo.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the first control, or the panel itself when it holds none.
    const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel.current)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;

      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    };

    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
      restoreTo.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const maxWidth = width === 'sm' ? 'max-w-sm' : width === 'lg' ? 'max-w-2xl' : 'max-w-lg';

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/55"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`ad-pop relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-xl`}
      >
        <div className="px-5 pt-5">
          <h2 id={titleId} className="font-display text-heading text-[1.05rem] font-semibold">
            {title}
          </h2>
          {description ? (
            <p id={descId} className="text-muted mt-1.5 text-[0.9rem]">
              {description}
            </p>
          ) : null}
        </div>
        {children ? <div className="px-5 py-4">{children}</div> : <div className="h-2" />}
        {footer ? (
          <div
            className="flex flex-wrap justify-end gap-2 px-5 py-3.5"
            style={{ borderTop: '1px solid var(--rb-ad-line)' }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A confirmation that requires a deliberate second action.
 *
 * `confirmWord` adds a type-to-confirm box, for the irreversible cases. The confirm
 * button stays disabled until it matches, so a reflexive Enter cannot delete anything.
 */
type ConfirmProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  confirmWord?: string;
  pending?: boolean;
};

/**
 * Closed means unmounted, so the type-to-confirm box starts empty every time the
 * dialog opens. Resetting it in an effect instead would leave the stale value on
 * screen for one frame — and React 19 rejects setState in an effect outright.
 */
export function ConfirmDialog(props: ConfirmProps) {
  if (!props.open) return null;
  return <ConfirmDialogBody {...props} />;
}

function ConfirmDialogBody({
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  confirmWord,
  pending = false,
}: ConfirmProps) {
  const [typed, setTyped] = useState('');
  const fieldId = useId();

  const ready = !confirmWord || typed.trim() === confirmWord;
  const confirm = useCallback(() => {
    if (ready && !pending) onConfirm();
  }, [ready, pending, onConfirm]);

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      description={description}
      width="sm"
      footer={
        <>
          <button type="button" className="ad-btn ad-btn-ghost" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button
            type="button"
            className={`ad-btn ${tone === 'danger' ? 'ad-btn-danger' : 'ad-btn-primary'}`}
            onClick={confirm}
            disabled={!ready || pending}
          >
            {pending ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      {confirmWord ? (
        <div>
          <label htmlFor={fieldId} className="ad-label">
            Type <span className="font-mono font-bold">{confirmWord}</span> to confirm
          </label>
          <input
            id={fieldId}
            className="ad-input"
            value={typed}
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
      ) : null}
    </Dialog>
  );
}
