import { afterEach, describe, expect, it, vi } from 'vitest';
import { restoreEnv, setEnv } from '../setup/env';
import { POST } from '@/app/api/inquiries/route';
import { transaction } from '@/lib/db';
import { sendMail, smtpConfigured } from '@/lib/mail';
import { notify } from '@/lib/comms/notifications';

vi.mock('@/lib/db', () => ({ query: vi.fn().mockResolvedValue([]), queryOne: vi.fn(), transaction: vi.fn() }));
vi.mock('@/lib/comms/notifications', () => ({ notify: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/mail', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/mail')>(),
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  restoreEnv();
  vi.clearAllMocks();
});

const url = 'http://localhost/api/inquiries?lang=en';

describe('public inquiry route', () => {
  it('rejects an oversized body based on its declared length', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    const result = await POST(new Request(url, {
      method: 'POST', headers: { 'content-length': '65537' },
    }));
    expect(result.status).toBe(413);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects an oversized stream with no declared length', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(40_000));
        controller.enqueue(new Uint8Array(40_000));
        controller.close();
      },
    });
    const options: RequestInit & { duplex: 'half' } = { method: 'POST', body, duplex: 'half' };
    const result = await POST(new Request(url, options));
    expect(result.status).toBe(413);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects an attachment while public uploads are disabled', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    const body = new FormData();
    body.append('files', new File(['test'], 'test.txt'));
    const result = await POST(new Request(url, { method: 'POST', body }));
    expect(result.status).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('saves a valid text-only inquiry and calls both email paths with mocked resources', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    setEnv('NOTIFY_EMAIL', 'owner@example.test');
    vi.mocked(transaction).mockResolvedValue({ id: 1, ref: 'RB-2611-0001' });
    const body = new FormData();
    Object.entries({
      name: 'Test Client', email: 'client@example.test', phone: '+880 1700 000000',
      contact_method: 'email', service: 'other', budget_range: 'under_5k',
      description: 'Synthetic project description for a test.',
    }).forEach(([name, value]) => body.set(name, value));
    const result = await POST(new Request(url, { method: 'POST', body }));
    expect(result.status).toBe(200);
    // `leadEvent` is null unless marketing permission is in force: no decision exists on
    // these requests, so there is no shared advertising event id to hand back.
    expect(await result.json()).toEqual({ ok: true, ref: 'RB-2611-0001', leadEvent: null });
    expect(transaction).toHaveBeenCalledOnce();
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@example.test' }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'client@example.test' }));
  });

  it('raises an in-app alert for whoever works leads, carrying no customer detail', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    vi.mocked(transaction).mockResolvedValue({ id: 7, ref: 'RB-2611-0007' });
    const body = new FormData();
    Object.entries({
      name: 'Test Client', email: 'client@example.test', phone: '+880 1700 000000',
      contact_method: 'email', service: 'other', budget_range: 'under_5k',
      description: 'Synthetic project description for a test.',
    }).forEach(([name, value]) => body.set(name, value));
    const result = await POST(new Request(url, { method: 'POST', body }));
    expect(result.status).toBe(200);

    expect(notify).toHaveBeenCalledOnce();
    const [alert] = vi.mocked(notify).mock.calls[0];
    expect(alert).toMatchObject({
      kind: 'lead_created',
      // Addressed to a permission, not to a maintained recipient list, so an administrator
      // without lead access never sees it.
      requiredPermission: 'leads.view',
      link: '/admin/leads/7',
      dedupeKey: 'lead_created:7',
    });
    // The reference is the only thing about the enquiry that goes into the alert.
    const text = `${alert.title} ${alert.body ?? ''}`;
    expect(text).toContain('RB-2611-0007');
    for (const leaked of ['Test Client', 'client@example.test', '+880 1700 000000', 'Synthetic project']) {
      expect(text).not.toContain(leaked);
    }
  });
});

/**
 * SMTP is intentionally left unconfigured for the first Hostinger deployment, so a saved
 * inquiry must never be reported as a failure, and must never be inserted twice, when mail
 * cannot be sent. These cover both ways that happens: no SMTP configuration at all, and a
 * configured server that rejects delivery.
 */
describe('inquiry persistence when email cannot be sent', () => {
  const validForm = () => {
    const body = new FormData();
    Object.entries({
      name: 'Test Client', email: 'client@example.test', phone: '+880 1700 000000',
      contact_method: 'email', service: 'other', budget_range: 'under_5k',
      description: 'Synthetic project description for a test.',
    }).forEach(([name, value]) => body.set(name, value));
    return body;
  };

  // Each case gets its own client IP so the shared in-memory rate-limit bucket, which is
  // keyed per IP, cannot make one case fail because of the requests before it.
  const post = (ip: string) => {
    setEnv('TRUSTED_CLIENT_IP_HEADER', 'x-forwarded-for');
    return POST(new Request(url, {
      method: 'POST', body: validForm(), headers: { 'x-forwarded-for': ip },
    }));
  };

  const expectSavedOnce = async (result: Response) => {
    expect(result.status).toBe(200);
    // `leadEvent` is null unless marketing permission is in force: no decision exists on
    // these requests, so there is no shared advertising event id to hand back.
    expect(await result.json()).toEqual({ ok: true, ref: 'RB-2611-0001', leadEvent: null });
    // Exactly one insert: a mail failure must not trigger a retry or a duplicate row.
    expect(transaction).toHaveBeenCalledOnce();
  };

  it('saves and returns the reference when SMTP is not configured in production', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    setEnv('NODE_ENV', 'production');
    setEnv('SMTP_HOST', '');
    setEnv('NOTIFY_EMAIL', 'owner@example.test');
    expect(smtpConfigured()).toBe(false);
    // The real sendMail throws in production when SMTP is absent; reproduce that exactly.
    vi.mocked(sendMail).mockRejectedValue(new Error('SMTP is not configured'));
    vi.mocked(transaction).mockResolvedValue({ id: 1, ref: 'RB-2611-0001' });

    await expectSavedOnce(await post('203.0.113.11'));
    // Both mail paths were attempted and both failed, yet the submission still succeeded.
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('saves and returns the reference when a configured SMTP server rejects delivery', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    setEnv('NODE_ENV', 'production');
    setEnv('SMTP_HOST', 'smtp.gmail.com');
    setEnv('NOTIFY_EMAIL', 'owner@example.test');
    expect(smtpConfigured()).toBe(true);
    vi.mocked(sendMail).mockRejectedValue(new Error('535 Authentication failed'));
    vi.mocked(transaction).mockResolvedValue({ id: 1, ref: 'RB-2611-0001' });

    await expectSavedOnce(await post('203.0.113.12'));
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('still saves when only the client confirmation fails', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    setEnv('SMTP_HOST', 'smtp.gmail.com');
    setEnv('NOTIFY_EMAIL', 'owner@example.test');
    vi.mocked(transaction).mockResolvedValue({ id: 1, ref: 'RB-2611-0001' });
    vi.mocked(sendMail).mockImplementation(async ({ to }) => {
      if (to === 'client@example.test') throw new Error('550 mailbox unavailable');
    });

    await expectSavedOnce(await post('203.0.113.13'));
    // The admin notification still went out, so the lead is not lost.
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@example.test' }));
  });

  it('reports a real save failure as a failure, so mail tolerance does not mask data loss', async () => {
    setEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    vi.mocked(transaction).mockRejectedValue(new Error('connection terminated'));

    const result = await post('203.0.113.14');
    expect(result.status).toBe(500);
    expect(await result.json()).toMatchObject({ ok: false });
    // No email may be sent for an inquiry that was never stored.
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('smtpConfigured', () => {
  it('tracks only whether a host is set, never whether delivery works', () => {
    setEnv('SMTP_HOST', '');
    expect(smtpConfigured()).toBe(false);
    setEnv('SMTP_HOST', 'smtp.gmail.com');
    expect(smtpConfigured()).toBe(true);
  });
});
