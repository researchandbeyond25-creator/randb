import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreEnv, setEnv } from '../setup/env';

/**
 * GP-06.3 / GAP-06-01 — the server-side delivery path, executed.
 *
 * These tests run `deliver()` through its real transport — the actual `fetch`, the actual
 * AbortController timeout, the actual retry loop and the actual response classification —
 * against an HTTP server this file starts on 127.0.0.1 and asserts on what arrived. A
 * payload-construction test could not show any of that: the interesting failures here are
 * "retried something it should not have", "sent after a withdrawal" and "put the token
 * somewhere it is kept", none of which are visible in a payload.
 *
 * Nothing in this file can reach a vendor. The loopback endpoint is accepted only with
 * `permitLoopbackDelivery`, and an external host additionally requires production plus
 * `MARKETING_LIVE_DELIVERY=enabled`, which the containment test below asserts is refused.
 */

vi.mock('@/lib/db', () => ({ query: vi.fn().mockResolvedValue([]), queryOne: vi.fn(), transaction: vi.fn() }));

const { queryOne } = await import('@/lib/db');
const {
  deliver,
  buildPayload,
  resolveEndpoint,
  classifyHttp,
  classifyThrow,
  leadEventId,
  ALLOWED_DELIVERY_HOSTS,
} = await import('@/lib/marketing/transport');
const { DEFAULT_EVENT_MAP } = await import('@/lib/marketing/registry');
import type { Integration } from '@/lib/marketing/registry';
import type { ConsentState } from '@/lib/consent/state';

const CAPI: Integration = {
  key: 'meta_capi',
  displayName: 'Meta Conversions API',
  vendor: 'meta',
  surface: 'server',
  requiredConsent: 'marketing',
  mode: 'live',
  publicId: '1234567890',
  credentialEnv: 'META_CAPI_ACCESS_TOKEN',
  eventMap: DEFAULT_EVENT_MAP.meta_capi as Record<string, string>,
  lastCheckedAt: null,
  lastCheckStatus: 'unknown',
  lastCheckDetail: '',
};

const PERMITTED: ConsentState = {
  status: 'resolved',
  analytics: true,
  marketing: true,
  receiptId: 'r'.repeat(22),
  policyVersion: '2026-12-01',
  decidedAt: Date.now(),
};

const DENIED: ConsentState = { ...PERMITTED, marketing: false };

/** Rows written by `record()`, so the tests can assert on the outcome that was stored. */
let written: Record<string, unknown>[] = [];
let integration: Integration | null = CAPI;
let priorDelivery: { status: string; transport: string } | null = null;

/** `getIntegration` reads a row and maps it; the mock has to answer in the row's shape. */
function asRow(value: Integration) {
  return {
    key: value.key,
    display_name: value.displayName,
    vendor: value.vendor,
    surface: value.surface,
    required_consent: value.requiredConsent,
    mode: value.mode,
    public_id: value.publicId,
    credential_env: value.credentialEnv,
    event_map: value.eventMap,
    last_checked_at: null,
    last_check_status: value.lastCheckStatus,
    last_check_detail: value.lastCheckDetail,
  };
}

function mockDb() {
  vi.mocked(queryOne).mockImplementation(async (sql: string, params?: unknown[]) => {
    if (sql.includes('FROM marketing_integrations')) return (integration ? asRow(integration) : null) as never;
    if (sql.includes('FROM marketing_deliveries')) return priorDelivery as never;
    if (sql.includes('INSERT INTO marketing_deliveries')) {
      written.push({ params });
      return { id: written.length } as never;
    }
    return null as never;
  });
}

/** A server that records what it received and answers however the test needs. */
function startServer(handler: (body: string) => { status: number; body?: string; delayMs?: number }) {
  const received: string[] = [];
  const server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      received.push(body);
      const answer = handler(body);
      const reply = () => {
        res.writeHead(answer.status, { 'content-type': 'application/json' });
        res.end(answer.body ?? '{"events_received":1}');
      };
      if (answer.delayMs) setTimeout(reply, answer.delayMs);
      else reply();
    });
  });
  return new Promise<{ url: string; received: string[]; close: () => Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/events`,
        received,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

const request = (event: 'lead_created' | 'lead_qualified' = 'lead_created', inquiryId = 41) => ({
  logicalEventId: leadEventId(event, inquiryId),
  destination: 'meta_capi' as const,
  event,
  inquiryId,
  payload: buildPayload({ destination: CAPI, event, logicalEventId: leadEventId(event, inquiryId) }),
});

beforeEach(() => {
  written = [];
  integration = CAPI;
  priorDelivery = null;
  mockDb();
  setEnv('META_CAPI_ACCESS_TOKEN', 'test-token-not-a-real-credential');
});

afterEach(() => {
  restoreEnv();
  vi.clearAllMocks();
});

describe('server-side delivery, executed against a local server', () => {
  it('sends the event and records it accepted', async () => {
    const server = await startServer(() => ({ status: 200 }));
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
      });
      expect(outcome.status).toBe('accepted');
      expect(outcome.transport).toBe('stub');
      expect(server.received).toHaveLength(1);

      const body = JSON.parse(server.received[0]) as { data: Record<string, unknown>[]; access_token?: string };
      expect(body.data[0].event_name).toBe('Lead');
      expect(body.data[0].event_id).toBe(request().logicalEventId);
      expect(body.data[0].action_source).toBe('website');
      // The credential travels in the body and nowhere else.
      expect(body.access_token).toBe('test-token-not-a-real-credential');
    } finally {
      await server.close();
    }
  });

  it('transmits no customer identifier of any kind', async () => {
    const server = await startServer(() => ({ status: 200 }));
    try {
      await deliver(request(), PERMITTED, { endpointOverride: server.url, permitLoopbackDelivery: true });
      const wire = server.received[0];
      expect(wire).not.toMatch(/user_data|\bem\b|\bph\b|\bfn\b|\bln\b|client_ip_address|client_user_agent/);
      expect(wire).not.toMatch(/@/);
      // Every field, and nothing in it that could be a phone number. `event_time` is a
      // unix timestamp and is the only long number allowed on the wire.
      const fields = JSON.parse(wire).data[0] as Record<string, unknown>;
      for (const [key, value] of Object.entries(fields)) {
        if (key === 'event_time') continue;
        expect(String(value)).not.toMatch(/\+?\d{9,}/);
      }
      // The inquiry id is not on the wire either: the event id is a hash of the fact.
      expect(JSON.parse(wire).data[0]).not.toHaveProperty('inquiry_id');
    } finally {
      await server.close();
    }
  });

  it('never writes the credential into the delivery record', async () => {
    const server = await startServer(() => ({ status: 200 }));
    try {
      await deliver(request(), PERMITTED, { endpointOverride: server.url, permitLoopbackDelivery: true });
      expect(JSON.stringify(written)).not.toContain('test-token-not-a-real-credential');
    } finally {
      await server.close();
    }
  });

  it('retries a 500 within its bound and stops', async () => {
    let calls = 0;
    const server = await startServer(() => {
      calls += 1;
      return { status: 500 };
    });
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
        maxAttempts: 3,
        sleep: async () => {},
      });
      expect(calls).toBe(3);
      expect(outcome.status).toBe('failed');
      expect(outcome.failureCategory).toBe('network');
      // The response body is not echoed into the record.
      expect(outcome.detail).toContain('500');
    } finally {
      await server.close();
    }
  });

  it('does not retry a 400: the platform has decided', async () => {
    let calls = 0;
    const server = await startServer(() => {
      calls += 1;
      return { status: 400, body: '{"error":{"message":"Invalid parameter"}}' };
    });
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
        maxAttempts: 3,
        sleep: async () => {},
      });
      expect(calls).toBe(1);
      expect(outcome.failureCategory).toBe('rejected');
      expect(outcome.detail).not.toContain('Invalid parameter');
    } finally {
      await server.close();
    }
  });

  it('times out rather than hanging, and classifies it as a timeout', async () => {
    const server = await startServer(() => ({ status: 200, delayMs: 400 }));
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
        maxAttempts: 1,
        timeoutMs: 250,
      });
      expect(outcome.status).toBe('failed');
      expect(outcome.failureCategory).toBe('timeout');
    } finally {
      await server.close();
    }
  });

  it('suppresses the retry when permission is withdrawn between attempts', async () => {
    let calls = 0;
    const server = await startServer(() => {
      calls += 1;
      return { status: 503 };
    });
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
        maxAttempts: 3,
        sleep: async () => {},
        recheckConsent: () => DENIED,
      });
      expect(calls).toBe(1);
      expect(outcome.status).toBe('skipped');
      expect(outcome.failureCategory).toBe('consent_withdrawn');
    } finally {
      await server.close();
    }
  });

  it('deduplicates an already accepted delivery without sending again', async () => {
    priorDelivery = { status: 'accepted', transport: 'stub' };
    let calls = 0;
    const server = await startServer(() => {
      calls += 1;
      return { status: 200 };
    });
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
      });
      expect(calls).toBe(0);
      expect(outcome.status).toBe('accepted');
      expect(outcome.detail).toMatch(/deduplicated/i);
      // No new row either: the existing record is the answer.
      expect(written).toHaveLength(0);
    } finally {
      await server.close();
    }
  });
});

describe('the gates, in order', () => {
  it('sends nothing for a disabled destination', async () => {
    integration = { ...CAPI, mode: 'disabled' };
    const outcome = await deliver(request(), PERMITTED, { permitLoopbackDelivery: true });
    expect(outcome.status).toBe('disabled');
    expect(outcome.failureCategory).toBe('disabled');
  });

  it('builds the request but sends nothing in test mode', async () => {
    integration = { ...CAPI, mode: 'test' };
    const server = await startServer(() => ({ status: 200 }));
    try {
      const outcome = await deliver(request(), PERMITTED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
      });
      expect(server.received).toHaveLength(0);
      expect(outcome.status).toBe('skipped');
      expect(outcome.transport).toBe('stub');
      // Distinguishable from 'disabled': it reports what it would have sent.
      expect(outcome.detail).toMatch(/Test mode\. The request was built for Lead/);
    } finally {
      await server.close();
    }
  });

  it('reports in test mode why a request could not be built', async () => {
    integration = { ...CAPI, mode: 'test' };
    const outcome = await deliver(request(), DENIED, { permitLoopbackDelivery: true });
    expect(outcome.failureCategory).toBe('validation');
    expect(outcome.detail).toMatch(/marketing permission is not in force/);
  });

  it('sends nothing without marketing permission', async () => {
    const server = await startServer(() => ({ status: 200 }));
    try {
      const outcome = await deliver(request(), DENIED, {
        endpointOverride: server.url,
        permitLoopbackDelivery: true,
      });
      expect(outcome.status).toBe('skipped');
      expect(outcome.failureCategory).toBe('consent_denied');
      expect(server.received).toHaveLength(0);
    } finally {
      await server.close();
    }
  });

  it('sends nothing on an unresolved decision', async () => {
    const outcome = await deliver(request(), { ...PERMITTED, status: 'unresolved' }, { permitLoopbackDelivery: true });
    expect(outcome.status).toBe('skipped');
  });

  it('sends nothing when the credential is absent', async () => {
    setEnv('META_CAPI_ACCESS_TOKEN', '');
    const outcome = await deliver(request(), PERMITTED, { permitLoopbackDelivery: true });
    expect(outcome.status).toBe('failed');
    expect(outcome.failureCategory).toBe('not_configured');
    expect(outcome.detail).toContain('META_CAPI_ACCESS_TOKEN');
  });

  it('sends nothing for an unmapped event', async () => {
    // A map that exists but does not cover this event. An *empty* stored map is a
    // different case, checked below: it means "no mapping was ever configured", and the
    // registry answers it with the shipped defaults rather than with silence.
    integration = { ...CAPI, eventMap: { lead_qualified: 'Lead' } };
    const outcome = await deliver(request(), PERMITTED, { permitLoopbackDelivery: true });
    expect(outcome.status).toBe('skipped');
    expect(outcome.failureCategory).toBe('validation');
    expect(outcome.detail).toContain('not mapped');
  });

  /**
   * Every `marketing_integrations.event_map` in the database was `{}`, so before this
   * fallback no event could be mapped for any destination: every delivery would have
   * reported "not mapped", the browser runtime would have dispatched nothing, and both
   * admin screens would have shown no mappings while the specification described them in
   * detail. The default map lived in code and was read by nobody.
   */
  it('falls back to the shipped map when nothing was ever configured', async () => {
    integration = { ...CAPI, eventMap: {} };
    const outcome = await deliver(request(), PERMITTED, { permitLoopbackDelivery: true });
    // Mapped, so it reaches the containment guard rather than failing validation.
    expect(outcome.failureCategory).not.toBe('validation');
    expect(outcome.detail).not.toContain('not mapped');
  });
});

describe('containment', () => {
  it('refuses an endpoint override without the loopback permission', () => {
    const resolved = resolveEndpoint(CAPI, { endpointOverride: 'http://127.0.0.1:9/x' });
    expect(resolved.ok).toBe(false);
  });

  it('refuses an endpoint override to any host that is not loopback', () => {
    const resolved = resolveEndpoint(CAPI, {
      endpointOverride: 'https://graph.facebook.com/v21.0/1/events',
      permitLoopbackDelivery: true,
    });
    expect(resolved.ok).toBe(false);
    if (!resolved.ok) expect(resolved.detail).toMatch(/loopback only/);
  });

  it('holds a real external endpoint behind the environment guard', async () => {
    // Everything else is satisfied: live mode, permission, credential, mapped event.
    const outcome = await deliver(request(), PERMITTED, {});
    expect(outcome.status).toBe('skipped');
    expect(outcome.failureCategory).toBe('disabled');
    expect(outcome.detail).toContain('MARKETING_LIVE_DELIVERY');
    expect(outcome.transport).toBe('mock');
  });

  it('allows exactly one external host', () => {
    expect([...ALLOWED_DELIVERY_HOSTS]).toEqual(['graph.facebook.com']);
    const resolved = resolveEndpoint(CAPI);
    expect(resolved.ok).toBe(true);
    if (resolved.ok) expect(new URL(resolved.url).hostname).toBe('graph.facebook.com');
  });

  it('has no server-side endpoint for destinations that are not implemented', () => {
    const ads = resolveEndpoint({ ...CAPI, key: 'google_ads', displayName: 'Google Ads' });
    expect(ads.ok).toBe(false);
    if (!ads.ok) expect(ads.detail).toMatch(/no server-side endpoint/);
  });
});

describe('classification', () => {
  it('maps status codes to retry decisions', () => {
    expect(classifyHttp(200)).toMatchObject({ ok: true, retryable: false });
    expect(classifyHttp(429)).toMatchObject({ ok: false, category: 'rate_limited', retryable: true });
    expect(classifyHttp(503)).toMatchObject({ ok: false, category: 'network', retryable: true });
    expect(classifyHttp(401)).toMatchObject({ ok: false, category: 'rejected', retryable: false });
  });

  it('never returns the thrown error text', () => {
    const abort = new Error('fetch failed for https://graph.facebook.com/v21.0/123/events');
    abort.name = 'AbortError';
    expect(classifyThrow(abort).category).toBe('timeout');
    expect(classifyThrow(abort).detail).not.toContain('graph.facebook.com');
    expect(classifyThrow(new Error('ECONNREFUSED 1.2.3.4')).detail).not.toContain('1.2.3.4');
  });
});
