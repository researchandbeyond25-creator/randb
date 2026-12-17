import { redirect } from 'next/navigation';
import AppShell from '@/components/admin/AppShell';
import { ToastProvider } from '@/components/admin/kit/Toast';
import { endSession } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { aggregateScopeClause } from '@/lib/access/session';
import { requireIdentity } from '@/lib/access/guard';

export const metadata = { title: 'Admin — Research & Beyond', robots: { index: false } };
export const dynamic = 'force-dynamic';

async function logout() {
  'use server';
  await endSession();
  redirect('/admin/login');
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // GP-07.4: the identity carries the role and the resolved permission set, so the shell
  // renders exactly the destinations this administrator may reach. Each of those routes
  // still checks the same permission itself.
  const admin = await requireIdentity();
  // One query for every sidebar badge. GP-05 counts the stage rather than the legacy
  // status, and due follow-ups are bounded in Asia/Dhaka by the database, never by the
  // browser's clock.
  // GP-08.1 — a badge is a count, and a count is information. The three badges are taken
  // inside the same record scope that decides which leads this administrator may open,
  // unless they hold `dashboard.company_metrics`. Otherwise the sidebar would tell an
  // operator with three leads that the business has two hundred.
  const scope = aggregateScopeClause(admin, 'i', 1);
  const row = await queryOne<{ pending: number; new_leads: number; due: number }>(
    `SELECT
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql} AND i.status = 'pending')  AS pending,
       (SELECT COUNT(*)::int FROM inquiries i WHERE ${scope.sql} AND i.stage  = 'new')      AS new_leads,
       (SELECT COUNT(*)::int FROM lead_tasks t JOIN inquiries i ON i.id = t.inquiry_id
         WHERE ${scope.sql}
           AND t.status = 'pending'
           AND (t.due_at AT TIME ZONE 'Asia/Dhaka')::date <= (now() AT TIME ZONE 'Asia/Dhaka')::date) AS due`,
    scope.values,
  );

  return (
    <ToastProvider>
      <AppShell
        email={admin.email}
        roleName={admin.roleName ?? 'No role assigned'}
        permissions={[...admin.permissions]}
        badges={{
          pendingInquiries: row?.pending ?? 0,
          newLeads: row?.new_leads ?? 0,
          dueFollowUps: row?.due ?? 0,
        }}
        /* Development-only navigation never reaches a production build. */
        showDev={process.env.NODE_ENV !== 'production'}
        logout={logout}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
