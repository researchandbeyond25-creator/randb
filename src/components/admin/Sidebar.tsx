'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useId, useMemo } from 'react';
import { IconClose, IconFile, IconShield, IconStar, IconTeam } from '@/components/icons';
import {
  IconBriefcase,
  IconChart,
  IconChevronDown,
  IconGrid,
  IconLayout,
} from './icons';
import { activeGroupId, DEV_ITEMS, NAV_GROUPS, type NavGroup, type NavItem } from './nav';
import { useStoredList } from './preferences';

/**
 * GP-03 — the admin sidebar.
 *
 * Grouped, expandable navigation with three honest link states:
 *
 *   ready    a working link.
 *   preview  a development-only screen; hidden entirely in a production build.
 *   planned  rendered as plain text with a "Planned" marker and the batch that
 *            delivers it. Never a link, so it cannot become a broken link.
 *
 * Collapsed state and which groups are open are interface preferences, kept in
 * localStorage and read through a store (see ./preferences) so that the server and
 * client renders agree. Nothing sensitive is stored.
 */

const GROUP_ICON: Record<string, typeof IconGrid> = {
  grid: IconGrid,
  layout: IconLayout,
  briefcase: IconBriefcase,
  star: IconStar,
  file: IconFile,
  users: IconTeam,
  chart: IconChart,
  shield: IconShield,
};

const OPEN_KEY = 'rb-admin-nav-open';

function isActive(pathname: string, item: NavItem) {
  if (!item.href) return false;
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export default function Sidebar({
  collapsed,
  badges,
  showDev,
  permissions,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  badges: Record<string, number>;
  /** False in a production build, which removes every preview destination. */
  showDev: boolean;
  /**
   * GP-07.4 — the permissions the signed-in administrator actually holds, resolved on the
   * server. An item whose permission is absent is not rendered. The route still refuses
   * the request on its own; this only avoids showing a door that will not open.
   */
  permissions: string[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const current = activeGroupId(pathname);
  const [saved, setSaved] = useStoredList(OPEN_KEY);

  // Derived, not stored: the active group is always forced open on top of the saved
  // set, so the current page can never be hidden inside a collapsed group.
  const open = useMemo(
    () =>
      current && !saved.includes(current)
        ? [...saved, current]
        : saved.length
          ? saved
          : current
            ? [current]
            : ['workspace'],
    [current, saved],
  );

  const toggle = useCallback(
    (id: string) => setSaved(open.includes(id) ? open.filter((g) => g !== id) : [...open, id]),
    [open, setSaved],
  );

  const allowed = useMemo(() => new Set(permissions), [permissions]);

  const groups = useMemo(() => {
    const visible = (item: NavItem) =>
      (showDev || item.status !== 'preview') && (!item.permission || allowed.has(item.permission));
    return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter(visible) }))
      // A group whose every destination is denied is not a heading worth rendering.
      .filter((g) => g.items.length > 0);
  }, [allowed, showDev]);

  return (
    <>
      {/* Mobile scrim */}
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      ) : null}

      <aside
        aria-label="Sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden transition-[width,transform] duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'w-[4.25rem]' : 'w-[16.5rem]'}`}
        style={{ background: 'var(--rb-ad-shell)', borderRight: '1px solid var(--rb-ad-shell-line)' }}
      >
        <div
          className="flex h-14 shrink-0 items-center justify-between px-3"
          style={{ borderBottom: '1px solid var(--rb-ad-shell-line)' }}
        >
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5" aria-label="Admin overview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark.png" alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain" />
            {!collapsed ? (
              <span className="truncate font-display text-[0.92rem] font-bold" style={{ color: 'var(--rb-ad-shell-strong)' }}>
                Research &amp; Beyond
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="-mr-1 flex h-9 w-9 items-center justify-center rounded-lg lg:hidden"
            style={{ color: 'var(--rb-ad-shell-text)' }}
          >
            <IconClose size={18} />
          </button>
        </div>

        <nav aria-label="Admin sections" className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-0.5">
            {groups.map((group) => (
              <SidebarGroup
                key={group.id}
                group={group}
                collapsed={collapsed}
                expanded={open.includes(group.id)}
                onToggle={() => toggle(group.id)}
                pathname={pathname}
                badges={badges}
                onNavigate={onCloseMobile}
              />
            ))}
          </ul>

          {showDev ? (
            <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--rb-ad-shell-line)' }}>
              {!collapsed ? (
                <p className="px-3 pb-1.5 text-[0.68rem] font-bold uppercase tracking-[0.12em]" style={{ color: 'rgb(255 180 120 / 0.9)' }}>
                  Development only
                </p>
              ) : null}
              <ul className="space-y-0.5">
                {DEV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <SidebarLink
                      item={item}
                      active={isActive(pathname, item)}
                      collapsed={collapsed}
                      badges={badges}
                      onNavigate={onNavigateSafe(onCloseMobile)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </nav>
      </aside>
    </>
  );
}

function onNavigateSafe(fn: () => void) {
  return fn;
}

function SidebarGroup({
  group,
  collapsed,
  expanded,
  onToggle,
  pathname,
  badges,
  onNavigate,
}: {
  group: NavGroup;
  collapsed: boolean;
  expanded: boolean;
  onToggle: () => void;
  pathname: string;
  badges: Record<string, number>;
  onNavigate: () => void;
}) {
  const panelId = useId();
  const Icon = GROUP_ICON[group.icon] ?? IconGrid;
  const hasActive = group.items.some((i) => isActive(pathname, i));

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        title={collapsed ? group.label : undefined}
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.86rem] font-semibold transition-colors"
        style={{
          color: hasActive ? 'var(--rb-ad-shell-strong)' : 'var(--rb-ad-shell-text)',
          background: hasActive && collapsed ? 'var(--rb-ad-shell-2)' : undefined,
        }}
      >
        <Icon size={18} className="shrink-0" />
        {!collapsed ? (
          <>
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
            <IconChevronDown
              size={15}
              className={`shrink-0 transition-transform duration-200 ${expanded ? '' : '-rotate-90'}`}
            />
          </>
        ) : null}
      </button>

      {!collapsed && expanded ? (
        <ul id={panelId} className="mb-1 ml-[1.45rem] space-y-0.5 border-l pl-2" style={{ borderColor: 'var(--rb-ad-shell-line)' }}>
          {group.items.map((item) => (
            <li key={item.label}>
              <SidebarLink
                item={item}
                active={isActive(pathname, item)}
                collapsed={false}
                badges={badges}
                onNavigate={onNavigate}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function SidebarLink({
  item,
  active,
  collapsed,
  badges,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  badges: Record<string, number>;
  onNavigate: () => void;
}) {
  const count = item.badge ? (badges[item.badge] ?? 0) : 0;

  // A planned module is text, never a link. This is what stops the navigation from
  // ever pointing at a page that does not exist.
  if (!item.href || item.status === 'planned') {
    return (
      <span
        className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-[0.84rem]"
        style={{ color: 'rgb(255 255 255 / 0.34)' }}
      >
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wide"
          style={{ background: 'rgb(255 255 255 / 0.07)', color: 'rgb(255 255 255 / 0.5)' }}
        >
          {item.batch ?? 'Planned'}
        </span>
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-[0.84rem] font-medium transition-colors"
      style={{
        color: active ? 'var(--rb-ad-shell-strong)' : 'var(--rb-ad-shell-text)',
        background: active ? 'var(--rb-ad-shell-2)' : undefined,
        boxShadow: active ? 'inset 2px 0 0 var(--rb-accent)' : undefined,
      }}
    >
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.status === 'preview' ? (
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[0.62rem] font-bold uppercase"
          style={{ background: 'rgb(255 170 90 / 0.18)', color: '#ffc187' }}
        >
          Dev
        </span>
      ) : null}
      {count > 0 ? (
        <span
          className="shrink-0 rounded-full px-1.5 py-0.5 text-[0.68rem] font-bold tabular-nums"
          style={{ background: 'var(--rb-accent)', color: '#fff' }}
        >
          {count}
        </span>
      ) : null}
    </Link>
  );
}
