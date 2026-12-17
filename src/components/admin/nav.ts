/**
 * GP-03/GP-04 — admin navigation architecture.
 *
 * The eight approved groups from the brief, with every destination carrying an honest
 * status:
 *
 *   ready    the module exists and the link works.
 *   preview  a development-only demonstration; it 404s in production, and the item is
 *            hidden from the sidebar in a production build.
 *   planned  specified but not built. Rendered as plain text with a "Planned" marker —
 *            never a link, so it cannot become a broken link or an empty page.
 *
 * This is the single rule that keeps the brief's requirement structural: "Only
 * implemented modules may have active navigation destinations."
 */

export type NavStatus = 'ready' | 'preview' | 'planned';

export type NavItem = {
  label: string;
  href?: string;
  status: NavStatus;
  /**
   * GP-07.4. The permission this destination needs. An item whose permission the current
   * administrator does not hold is not rendered.
   *
   * **This is presentation, not protection.** Every route listed here also calls
   * `requirePermission()` for the same key, and the route tests request these paths
   * directly with sessions that were never shown the link. Hiding a link has never
   * stopped anybody from typing a URL.
   *
   * An item with no permission is visible to any signed-in administrator; those are the
   * destinations that need only a valid session.
   */
  permission?: string;
  /** Matches the exact path only; otherwise the path and its descendants. */
  exact?: boolean;
  /** Which GP batch delivers this, shown on planned items. */
  batch?: string;
  /** Key for a live count badge, resolved by the shell. */
  badge?: 'pendingInquiries' | 'newLeads' | 'dueFollowUps';
};

export type NavGroup = {
  id: string;
  label: string;
  icon: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    icon: 'grid',
    items: [
      { label: 'Overview', href: '/admin', status: 'ready', exact: true, permission: 'dashboard.view' },
      { label: 'Activity Center', status: 'planned', batch: 'GP-10' },
    ],
  },
  {
    id: 'website',
    label: 'Website Management',
    icon: 'layout',
    items: [
      { label: 'Page Builder', href: '/admin/pages/home', status: 'ready', permission: 'content.edit' },
      { label: 'Hero', href: '/admin/pages/hero', status: 'ready', permission: 'content.edit' },
      { label: 'Navigation', href: '/admin/pages/navigation', status: 'ready', permission: 'content.edit' },
      { label: 'CTA Manager', href: '/admin/ctas', status: 'ready', permission: 'content.edit' },
      { label: 'Closing call to action', href: '/admin/pages/final-cta', status: 'ready', permission: 'content.edit' },
      { label: 'Footer', href: '/admin/pages/footer', status: 'ready', permission: 'content.edit' },
    ],
  },
  {
    id: 'business',
    label: 'Business Management',
    icon: 'briefcase',
    items: [
      { label: 'Services', href: '/admin/services', status: 'ready', permission: 'content.edit' },
      { label: 'Products', href: '/admin/content/products', status: 'ready', permission: 'content.edit' },
      { label: 'Projects', href: '/admin/content/projects', status: 'ready', permission: 'content.edit' },
      { label: 'Case Studies', href: '/admin/content/case-studies', status: 'ready', permission: 'content.edit' },
    ],
  },
  {
    id: 'brand',
    label: 'Brand and Expertise',
    icon: 'star',
    items: [
      { label: 'Industries', href: '/admin/content/industries', status: 'ready', permission: 'content.edit' },
      { label: 'Technologies', href: '/admin/content/technology', status: 'ready', permission: 'content.edit' },
      { label: 'Why Research & Beyond', href: '/admin/content/why-us', status: 'ready', permission: 'content.edit' },
      { label: 'Capabilities', href: '/admin/content/capabilities', status: 'ready', permission: 'content.edit' },
      { label: 'Team', href: '/admin/content/team', status: 'ready', permission: 'content.edit' },
      { label: 'Testimonials', href: '/admin/testimonials', status: 'ready', permission: 'content.edit' },
    ],
  },
  {
    id: 'content',
    label: 'Content Management',
    icon: 'file',
    items: [
      { label: 'Media Library', href: '/admin/media', status: 'ready', permission: 'media.view' },
      { label: 'Announcements', href: '/admin/content/announcements', status: 'ready', permission: 'content.edit' },
      { label: 'Knowledge and Insights', status: 'planned', batch: 'GP-18' },
      { label: 'FAQ', href: '/admin/faqs', status: 'ready', permission: 'content.edit' },
    ],
  },
  {
    id: 'customers',
    label: 'Customer Management',
    icon: 'users',
    items: [
      // GP-05 replaced "Project requests" with the CRM. /admin/inquiries forwards to
      // /admin/leads so an old link or bookmark still lands somewhere correct, and there
      // is only ever one pipeline to work.
      { label: 'Leads', href: '/admin/leads', status: 'ready', exact: true, badge: 'newLeads', permission: 'leads.view' },
      { label: 'Pipeline', href: '/admin/leads/pipeline', status: 'ready', permission: 'leads.view' },
      { label: 'Qualification', href: '/admin/leads/qualification', status: 'ready', permission: 'leads.qualify' },
      { label: 'Follow-ups', href: '/admin/leads/follow-ups', status: 'ready', badge: 'dueFollowUps', permission: 'leads.view' },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing and Growth',
    icon: 'chart',
    items: [
      // Every entry here is a route that exists. Campaign reporting stops where the data
      // does: lead and session counts per campaign, and no spend, clicks or return on ad
      // spend, because this system has no authorized source for those.
      { label: 'Marketing Overview', href: '/admin/marketing', status: 'ready', exact: true, permission: 'marketing.view' },
      { label: 'Acquisition', href: '/admin/marketing/acquisition', status: 'ready', permission: 'marketing.view' },
      { label: 'Campaign Performance', href: '/admin/marketing/campaigns', status: 'ready', permission: 'marketing.view' },
      { label: 'Landing Pages', href: '/admin/marketing/landing-pages', status: 'ready', permission: 'marketing.view' },
      { label: 'Conversion Funnel', href: '/admin/marketing/funnel', status: 'ready', permission: 'marketing.view' },
      { label: 'Lead Attribution', href: '/admin/marketing/attribution', status: 'ready', permission: 'marketing.view' },
      { label: 'Campaign Link Generator', href: '/admin/marketing/links', status: 'ready', permission: 'marketing.links' },
      { label: 'Tracking Diagnostics', href: '/admin/marketing/diagnostics', status: 'ready', permission: 'marketing.view' },
      { label: 'Tracking Integrations', href: '/admin/marketing/integrations', status: 'ready', permission: 'marketing.integrations' },
      // GP-06.1. Consent comes before anything it gates in the code; in the menu it sits
      // last because it is configured once, not read daily.
      { label: 'Consent and Privacy', href: '/admin/marketing/consent', status: 'ready', permission: 'consent.view' },
    ],
  },
  {
    id: 'intelligence',
    label: 'Business Intelligence',
    icon: 'chart',
    items: [
      { label: 'Reports', href: '/admin/reports', status: 'ready', exact: true, permission: 'reports.view' },
      { label: 'Lead Performance', href: '/admin/reports/leads', status: 'ready', permission: 'reports.view' },
      { label: 'Acquisition and Demand', href: '/admin/reports/acquisition', status: 'ready', permission: 'reports.view' },
      { label: 'Team Workload', href: '/admin/reports/team', status: 'ready', permission: 'reports.view' },
      { label: 'Operations Health', href: '/admin/reports/operations', status: 'ready', permission: 'reports.view' },
    ],
  },
  {
    id: 'seo',
    label: 'Search Visibility',
    icon: 'layout',
    items: [
      { label: 'SEO Overview', href: '/admin/seo', status: 'ready', exact: true, permission: 'seo.view' },
      { label: 'Site Defaults', href: '/admin/seo/defaults', status: 'ready', permission: 'seo.edit' },
      { label: 'Pages', href: '/admin/seo/pages', status: 'ready', permission: 'seo.edit' },
      { label: 'Redirects', href: '/admin/seo/redirects', status: 'ready', permission: 'seo.redirects' },
      { label: 'Diagnostics', href: '/admin/seo/diagnostics', status: 'ready', permission: 'seo.view' },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    icon: 'file',
    items: [
      { label: 'Communication Center', href: '/admin/communication', status: 'ready', exact: true, permission: 'comms.view' },
      { label: 'Email Templates', href: '/admin/communication/templates', status: 'ready', permission: 'comms.templates' },
      { label: 'Delivery Diagnostics', href: '/admin/communication/diagnostics', status: 'ready', permission: 'comms.view' },
      { label: 'Notifications', href: '/admin/notifications', status: 'ready', permission: 'notifications.view' },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: 'shield',
    items: [
      { label: 'Business Settings', href: '/admin/settings', status: 'ready', permission: 'settings.view' },
      { label: 'Administrators', href: '/admin/access/users', status: 'ready', permission: 'admins.view' },
      { label: 'Roles and Permissions', href: '/admin/access/roles', status: 'ready', permission: 'roles.view' },
      { label: 'Security Diagnostics', href: '/admin/security', status: 'ready', exact: true, permission: 'security.view' },
      { label: 'Audit Log', href: '/admin/security/audit', status: 'ready', permission: 'audit.view' },
    ],
  },
];

/** Development-only entries, filtered out of a production build by the shell. */
export const DEV_ITEMS: NavItem[] = [
  { label: 'Component Library', href: '/admin/dev/components', status: 'preview' },
  // GP-04 replaced the read-only Section Manager with the working Page Builder at
  // /admin/pages/home. The old screen stays reachable in development only, as the
  // before-and-after record of that change; it is excluded from production builds by
  // the segment layout and from the sidebar by `showDev`.
  { label: 'Section Manager (superseded)', href: '/admin/dev/section-manager', status: 'preview' },
];

/**
 * Human-readable trail for a path. Derived from the nav tree so a breadcrumb can never
 * name a page that does not exist in the navigation.
 */
export function breadcrumbFor(pathname: string): { label: string; href?: string }[] {
  if (pathname === '/admin') return [{ label: 'Overview' }];

  // Exact matches are resolved across every group before any prefix match is considered.
  // Otherwise a nested destination such as /admin/leads/pipeline would be claimed by its
  // parent /admin/leads and shown as "Leads › #pipeline" rather than as its own page.
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href && item.href !== '/admin' && pathname === item.href) {
        return [{ label: group.label }, { label: item.label }];
      }
    }
  }

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (!item.href || item.href === '/admin') continue;
      if (pathname.startsWith(`${item.href}/`)) {
        const tail = pathname.slice(item.href.length + 1);
        const leaf = tail === 'new' ? 'New' : `#${tail}`;
        return [{ label: group.label }, { label: item.label, href: item.href }, { label: leaf }];
      }
    }
  }

  for (const item of DEV_ITEMS) {
    if (item.href && pathname.startsWith(item.href)) {
      return [{ label: 'Development' }, { label: item.label }];
    }
  }

  return [{ label: 'Admin' }];
}

/** Which group contains the active path, so the sidebar can open it on load. */
export function activeGroupId(pathname: string): string | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (!item.href) continue;
      if (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        return group.id;
      }
    }
  }
  return null;
}
