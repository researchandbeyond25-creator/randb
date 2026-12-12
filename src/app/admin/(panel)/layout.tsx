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
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM inquiries WHERE status = 'pending'`,
  );

  return (
    <ToastProvider>
      <AppShell
        email={admin.email}
        badges={{ pendingInquiries: row?.n ?? 0 }}
        /* Development-only navigation never reaches a production build. */
        showDev={process.env.NODE_ENV !== 'production'}
        logout={logout}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
