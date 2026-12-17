'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { IconChevronRight, IconExternal, IconLogout, IconPanelLeft } from './icons';
import { IconMenu, IconMoon, IconSun } from '@/components/icons';
import { breadcrumbFor } from './nav';
import { useDarkTheme } from './preferences';

/**
 * GP-03 — the admin top bar.
 *
 * Holds only controls that do something: sidebar collapse, mobile menu, breadcrumbs,
 * a link to the live site, the theme switch and the account menu with logout. There is
 * deliberately no notification bell and no global search — both were listed in the
 * brief's "do not introduce non-functional" clause, and neither has a backing feature.
 */
export default function TopBar({
  email,
  roleName,
  collapsed,
  onToggleCollapsed,
  onOpenMobile,
  logout,
}: {
  email: string;
  /** GP-07.4: shown in the account menu so an administrator can see their own authority. */
  roleName: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenMobile: () => void;
  logout: () => Promise<void>;
}) {
  const pathname = usePathname();
  const trail = breadcrumbFor(pathname);

  return (
    <header
      className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 px-3 sm:px-5"
      style={{ background: 'var(--rb-ad-shell)', borderBottom: '1px solid var(--rb-ad-shell-line)' }}
    >
      <button
        type="button"
        onClick={onOpenMobile}
        aria-label="Open navigation"
        className="flex h-9 w-9 items-center justify-center rounded-lg lg:hidden"
        style={{ color: 'var(--rb-ad-shell-text)' }}
      >
        <IconMenu size={19} />
      </button>

      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-pressed={collapsed}
        className="hidden h-9 w-9 items-center justify-center rounded-lg lg:flex"
        style={{ color: 'var(--rb-ad-shell-text)' }}
      >
        <IconPanelLeft size={18} />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1 text-[0.84rem]">
          {trail.map((crumb, i) => (
            <li key={`${crumb.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {i > 0 ? (
                <IconChevronRight size={13} className="shrink-0" style={{ color: 'rgb(255 255 255 / 0.3)' }} />
              ) : null}
              {crumb.href ? (
                <Link href={crumb.href} className="truncate hover:underline" style={{ color: 'var(--rb-ad-shell-text)' }}>
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className="truncate"
                  style={{ color: i === trail.length - 1 ? 'var(--rb-ad-shell-strong)' : 'var(--rb-ad-shell-text)' }}
                  aria-current={i === trail.length - 1 ? 'page' : undefined}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <a
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        className="hidden h-9 items-center gap-1.5 rounded-lg px-2.5 text-[0.84rem] font-medium sm:flex"
        style={{ color: 'var(--rb-ad-shell-text)' }}
      >
        <IconExternal size={15} />
        View site
      </a>

      <ThemeButton />
      <AccountMenu email={email} roleName={roleName} logout={logout} />
    </header>
  );
}

/** Reuses the public site's `rb-theme` key, so one device preference covers both. */
function ThemeButton() {
  const [dark, setDark] = useDarkTheme();

  return (
    <button
      type="button"
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setDark(!dark)}
      className="flex h-9 w-9 items-center justify-center rounded-lg"
      style={{ color: 'var(--rb-ad-shell-text)' }}
    >
      {dark ? <IconSun size={17} /> : <IconMoon size={17} />}
    </button>
  );
}

function AccountMenu({ email, roleName, logout }: { email: string; roleName: string; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const initial = email.trim().charAt(0).toUpperCase() || 'A';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Administrator account"
        className="flex h-9 w-9 items-center justify-center rounded-full text-[0.82rem] font-bold"
        style={{ background: 'var(--rb-accent)', color: '#fff' }}
      >
        {initial}
      </button>

      {open ? (
        <div role="menu" className="ad-pop absolute right-0 top-11 w-60 overflow-hidden p-1.5">
          <div className="border-line border-b px-3 py-2.5">
            <p className="text-heading text-[0.84rem] font-semibold">Signed in</p>
            <p className="text-muted mt-0.5 truncate text-[0.8rem]">{email}</p>
            <p className="text-subtle mt-0.5 truncate text-[0.75rem]">{roleName}</p>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            className="text-ink hover:bg-ad-hover mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-[0.86rem] sm:hidden"
          >
            <IconExternal size={15} />
            View site
          </a>
          <form action={logout}>
            <button
              type="submit"
              role="menuitem"
              className="text-ink hover:bg-ad-hover flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[0.86rem]"
            >
              <IconLogout size={15} />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
