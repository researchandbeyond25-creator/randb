'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStoredFlag } from './preferences';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

/**
 * GP-03 — the admin application shell.
 *
 * Replaces the previous horizontal tab bar with a sidebar workspace. The collapsed
 * state is an interface preference kept in localStorage and read through a store (see
 * ./preferences), so the server render and the first client render agree and hydration
 * stays clean.
 *
 * `showDev` is passed from the server (it reads NODE_ENV), so a production build
 * never even renders the development navigation entries.
 */

const COLLAPSE_KEY = 'rb-admin-sidebar-collapsed';

export default function AppShell({
  email,
  badges,
  showDev,
  permissions,
  roleName,
  logout,
  children,
}: {
  email: string;
  badges: Record<string, number>;
  showDev: boolean;
  /** Resolved on the server from the administrator's role. See Sidebar. */
  permissions: string[];
  roleName: string;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useStoredFlag(COLLAPSE_KEY, false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = useCallback(() => setCollapsed(!collapsed), [collapsed, setCollapsed]);

  // Close the mobile drawer on Escape, matching the dialog behaviour.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="admin-root flex min-h-screen" style={{ background: 'var(--rb-ad-canvas)' }}>
      <Sidebar
        collapsed={collapsed}
        badges={badges}
        showDev={showDev}
        permissions={permissions}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          email={email}
          roleName={roleName}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          onOpenMobile={() => setMobileOpen(true)}
          logout={logout}
        />
        <main className="text-ink min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[82rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
