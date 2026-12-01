import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/inquiries/route';
import { transaction } from '@/lib/db';
import { sendMail } from '@/lib/mail';

vi.mock('@/lib/db', () => ({ query: vi.fn().mockResolvedValue([]), queryOne: vi.fn(), transaction: vi.fn() }));
vi.mock('@/lib/mail', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/mail')>(),
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const url = 'http://localhost/api/inquiries?lang=en';

describe('public inquiry route', () => {
  it('rejects an oversized body based on its declared length', async () => {
    vi.stubEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    const result = await POST(new Request(url, {
      method: 'POST', headers: { 'content-length': '65537' },
    }));
    expect(result.status).toBe(413);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects an oversized stream with no declared length', async () => {
    vi.stubEnv('PUBLIC_UPLOADS_ENABLED', 'false');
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
    vi.stubEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    const body = new FormData();
    body.append('files', new File(['test'], 'test.txt'));
    const result = await POST(new Request(url, { method: 'POST', body }));
    expect(result.status).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('saves a valid text-only inquiry and calls both email paths with mocked resources', async () => {
    vi.stubEnv('PUBLIC_UPLOADS_ENABLED', 'false');
    vi.stubEnv('NOTIFY_EMAIL', 'owner@example.test');
    vi.mocked(transaction).mockResolvedValue({ id: 1, ref: 'RB-2611-0001' });
    const body = new FormData();
    Object.entries({
      name: 'Test Client', email: 'client@example.test', phone: '+880 1700 000000',
      contact_method: 'email', service: 'other', budget_range: 'under_5k',
      description: 'Synthetic project description for a test.',
    }).forEach(([name, value]) => body.set(name, value));
    const result = await POST(new Request(url, { method: 'POST', body }));
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true, ref: 'RB-2611-0001' });
    expect(transaction).toHaveBeenCalledOnce();
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@example.test' }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'client@example.test' }));
  });
});
