'use client';

import { useState } from 'react';
import { IconDrag, IconEye, IconEyeOff } from '../icons';
import { Pill } from '../kit/status';

/**
 * GP-04 — reordering the homepage.
 *
 * Keyboard buttons rather than pointer dragging. A drag handle that only responds to a
 * mouse is not operable by keyboard, and the brief requires the panel to be usable
 * without one; up and down controls are operable by both and need no live region to
 * announce where an item landed.
 *
 * The new order is submitted as one hidden field, so the server applies it in a single
 * statement and no half-reordered page is ever readable.
 */

export type SectionItem = {
  key: string;
  label: string;
  enabled: boolean;
  structural: boolean;
  renderable: boolean;
  source: string;
  propertyCount: number;
};

export default function SectionOrder({ items }: { items: SectionItem[] }) {
  const [order, setOrder] = useState(items);
  const [dirty, setDirty] = useState(false);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    setDirty(true);
  };

  return (
    <>
      <input type="hidden" name="order" value={order.map((o) => o.key).join(',')} />

      <ul>
        {order.map((item, index) => (
          <li
            key={item.key}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
            style={{ borderTop: '1px solid var(--rb-ad-line)' }}
          >
            <span className="text-subtle shrink-0" aria-hidden="true">
              <IconDrag size={15} />
            </span>

            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                className="ad-btn ad-btn-ghost ad-btn-sm"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Move ${item.label} up`}
              >
                ↑
              </button>
              <button
                type="button"
                className="ad-btn ad-btn-ghost ad-btn-sm"
                onClick={() => move(index, 1)}
                disabled={index === order.length - 1}
                aria-label={`Move ${item.label} down`}
              >
                ↓
              </button>
            </span>

            <span className="min-w-0 flex-1">
              <a href={`/admin/pages/home/${item.key}`} className="text-heading text-[0.92rem] font-semibold underline">
                {item.label}
              </a>
              <span className="text-subtle block text-[0.8rem]">{item.source}</span>
            </span>

            <span className="flex shrink-0 flex-wrap items-center gap-2">
              {item.propertyCount > 0 ? (
                <Pill tone="neutral">{item.propertyCount} setting{item.propertyCount === 1 ? '' : 's'}</Pill>
              ) : null}
              {item.structural ? <Pill tone="neutral">Always on</Pill> : null}
              {!item.enabled ? (
                <Pill tone="neutral">
                  <IconEyeOff size={12} />
                  Turned off
                </Pill>
              ) : item.renderable ? (
                <Pill tone="success">
                  <IconEye size={12} />
                  Showing
                </Pill>
              ) : (
                <Pill tone="warning">
                  <IconEyeOff size={12} />
                  Hidden — no content
                </Pill>
              )}
            </span>
          </li>
        ))}
      </ul>

      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        style={{ borderTop: '1px solid var(--rb-ad-line)' }}
      >
        <p className="text-muted text-[0.84rem]">
          {dirty ? 'The order has changed. Save it, then publish the page.' : 'Move a section with the arrows.'}
        </p>
        <button type="submit" className="ad-btn ad-btn-primary" disabled={!dirty}>
          Save the order
        </button>
      </div>
    </>
  );
}
