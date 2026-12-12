import Link from 'next/link';

/**
 * GP-03 — in-page tabs, as links.
 *
 * Each tab is a URL, so a tab is linkable and the back button works. That rules out
 * the usual `role="tablist"` keyboard model, which is for panels swapped in place;
 * this is navigation, and it is marked up as navigation.
 */
export function Tabs({
  items,
  active,
  label,
}: {
  items: { id: string; label: string; href: string; count?: number }[];
  active: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="mb-5 -mx-1 overflow-x-auto">
      <ul className="flex min-w-max items-center gap-1 px-1">
        {items.map((item) => {
          const on = item.id === active;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={on ? 'page' : undefined}
                data-on={on ? 'true' : 'false'}
                className="ad-tab"
              >
                {item.label}
                {typeof item.count === 'number' ? <span className="ad-chip-count">{item.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
