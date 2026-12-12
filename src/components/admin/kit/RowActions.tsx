'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IconMore } from '../icons';

/**
 * GP-03 — the per-row action menu.
 *
 * Arrow keys move between items, Home and End jump to the ends, Escape closes and
 * returns focus to the trigger. Destructive items are marked and placed last, behind a
 * separator, so Delete is never adjacent to Edit.
 *
 * There is deliberately no bulk-selection checkbox column and no bulk delete: the
 * brief rules out unsafe bulk deletion, and nothing in the panel currently has a safe
 * bulk operation behind it.
 */

export type RowAction =
  | { kind: 'link'; label: string; href: string; icon?: React.ReactNode }
  | { kind: 'button'; label: string; onSelect: () => void; icon?: React.ReactNode; destructive?: boolean };

export default function RowActions({ actions, label = 'Row actions' }: { actions: RowAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const close = useCallback(
    (restoreFocus = true) => {
      setOpen(false);
      if (restoreFocus) trigger.current?.focus();
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onMenuKey = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(index + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(index - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (e.key === 'Tab') {
        close(false);
      }
    },
    [close],
  );

  const destructive = actions.filter((a) => a.kind === 'button' && a.destructive);
  const ordinary = actions.filter((a) => !(a.kind === 'button' && a.destructive));

  const renderItem = (action: RowAction, i: number) =>
    action.kind === 'link' ? (
      <Link
        key={`${action.label}-${i}`}
        href={action.href}
        role="menuitem"
        className="ad-menuitem"
        onClick={() => setOpen(false)}
      >
        {action.icon}
        {action.label}
      </Link>
    ) : (
      <button
        key={`${action.label}-${i}`}
        type="button"
        role="menuitem"
        data-destructive={action.destructive ? 'true' : undefined}
        className="ad-menuitem"
        onClick={() => {
          setOpen(false);
          action.onSelect();
        }}
      >
        {action.icon}
        {action.label}
      </button>
    );

  return (
    <div className="relative inline-block text-left">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="ad-btn ad-btn-ghost h-9 w-9 !px-0"
      >
        <IconMore size={16} />
      </button>

      {open ? (
        <div
          ref={menu}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className="ad-pop absolute right-0 z-30 mt-1 w-48 p-1.5 text-left"
        >
          {ordinary.map(renderItem)}
          {destructive.length > 0 && ordinary.length > 0 ? (
            <div role="separator" className="my-1.5 h-px" style={{ background: 'var(--rb-ad-line)' }} />
          ) : null}
          {destructive.map((action, i) => renderItem(action, ordinary.length + i))}
        </div>
      ) : null}
    </div>
  );
}
