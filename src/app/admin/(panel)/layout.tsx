import { redirect } from 'next/navigation';
import AppShell from '@/components/admin/AppShell';
import { ToastProvider } from '@/components/admin/kit/Toast';
import { endSession, requireAdmin } from '@/lib/auth';
import { queryOne } from '@/lib/db';

export const metadata = { title: 'Admin — Research & Beyond', robots: { index: false } };
export const dynamic = 'force-dynamic';

async function logout() {
  'use server';
  await endSession();
  redirect('/admin/login');
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  // One query for every sidebar badge. GP-05 counts the stage rather than the legacy
  // status, and due follow-ups are bounded in Asia/Dhaka by the database, never by the
  // browser's clock.
  const row = await queryOne<{ pending: number; new_leads: number; due: number }>(
    `SELECT
       (SELECT COUNT(*)::int FROM inquiries WHERE status = 'pending')  AS pending,
       (SELECT COUNT(*)::int FROM inquiries WHERE stage  = 'new')      AS new_leads,
       (SELECT COUNT(*)::int FROM lead_tasks
         WHERE status = 'pending'
           AND (due_at AT TIME ZONE 'Asia/Dhaka')::date <= (now() AT TIME ZONE 'Asia/Dhaka')::date) AS due`,
  );

  return (
    <ToastProvider>
      <AppShell
        email={admin.email}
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
