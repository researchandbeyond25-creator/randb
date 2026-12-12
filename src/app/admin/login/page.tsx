import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentAdmin, startSession } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const metadata = { title: 'Admin login — Research & Beyond', robots: { index: false } };
export const dynamic = 'force-dynamic';

async function login(formData: FormData) {
  'use server';

  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) redirect('/admin/login?error=missing');
  if (email.length > 254 || password.length > 256) redirect('/admin/login?error=invalid');
  if (!rateLimit(`login-ip:${clientIp(await headers())}`, 30, 10 * 60 * 1000)) redirect('/admin/login?error=throttled');
  if (!rateLimit(`login:${email}`, 8, 10 * 60 * 1000)) redirect('/admin/login?error=throttled');

  const admin = await queryOne<{ id: number; password_hash: string }>(
    'SELECT id, password_hash FROM admins WHERE email = $1',
    [email],
  );
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    redirect('/admin/login?error=invalid');
  }

  await startSession(admin.id, admin.password_hash);
  redirect('/admin');
}

const MESSAGES: Record<string, string> = {
  missing: 'Enter your email and password.',
  invalid: 'Email or password is incorrect.',
  throttled: 'Too many attempts. Try again in a few minutes.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getCurrentAdmin()) redirect('/admin');
  const { error } = await searchParams;

  return (
    <main
      className="admin-root flex min-h-screen items-center justify-center px-4 py-12"
      style={{ background: 'var(--rb-ad-shell)' }}
    >
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-full.png" alt="Research & Beyond" width={140} height={120} className="h-24 w-auto" />
        </div>

        <form action={login} className="ad-card mt-7 p-6">
          <h1 className="font-display text-heading text-[1.25rem] font-semibold">Admin sign in</h1>
          <p className="text-muted mt-1 text-[0.88rem]">
            Manage project requests, website content and business records.
          </p>

          {error ? (
            <div role="alert" data-tone="danger" className="ad-message mt-5">
              {MESSAGES[error] ?? 'Could not sign in.'}
            </div>
          ) : null}

          <div className="mt-5">
            <label htmlFor="email" className="ad-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              className="ad-input"
              autoFocus
            />
          </div>

          <div className="mt-4">
            <label htmlFor="password" className="ad-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="ad-input"
            />
          </div>

          <button type="submit" className="ad-btn ad-btn-primary mt-6 w-full">
            Sign in
          </button>
        </form>

        <p className="mt-6 text-center text-[0.86rem]" style={{ color: 'var(--rb-ad-shell-text)' }}>
          <Link href="/" className="hover:underline">
            ← Back to the website
          </Link>
        </p>
      </div>
    </main>
  );
}
