'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MessageTone } from './feedback';

/**
 * GP-03 — transient confirmations.
 *
 * Used for the result of an action the user just took ("Saved", "Order updated"), not
 * for anything they must act on — that belongs in an InlineMessage that stays put.
 *
 * The live region is polite and always mounted, so a screen reader announces the
 * message rather than the region appearing. Dismissal is manual as well as timed,
 * because an auto-dismiss alone fails anyone who reads slowly.
 */

type Toast = { id: number; tone: MessageTone; message: string };

const ToastContext = createContext<((message: string, tone?: MessageTone) => void) | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);

  const push = useCallback((message: string, tone: MessageTone = 'success') => {
    const id = next.current++;
    setToasts((prev) => [...prev, { id, tone, message }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <ToastRow key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastRow({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 6000);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div data-tone={toast.tone} className="ad-message ad-pop pointer-events-auto flex max-w-md items-start gap-3">
      <span className="min-w-0 flex-1">{toast.message}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 text-[0.8rem] font-semibold underline underline-offset-2"
      >
        Dismiss
      </button>
    </div>
  );
}

/**
 * Returns a function that shows a toast, or a no-op outside a provider. A no-op is the
 * right fallback: a missing confirmation must never break the action itself.
 */
export function useToast() {
  const push = useContext(ToastContext);
  return useMemo(() => push ?? (() => {}), [push]);
}
