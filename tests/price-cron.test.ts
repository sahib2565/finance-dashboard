import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ refreshPrices: vi.fn(), verifySessionToken: vi.fn() }));
vi.mock('@/lib/market', () => ({ refreshPrices: mocks.refreshPrices }));
vi.mock('@/lib/auth', () => ({ SESSION_COOKIE: 'fd_session', verifySessionToken: mocks.verifySessionToken }));

import { GET } from '@/app/api/cron/prices/route';
import { proxy } from '@/proxy';

const secret = 'test-cron-secret-with-at-least-32-characters';
const request = (authorization?: string) => new Request('https://example.test/api/cron/prices', {
  headers: authorization ? { authorization } : {},
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CRON_SECRET', secret);
  mocks.verifySessionToken.mockResolvedValue(false);
  mocks.refreshPrices.mockResolvedValue({ updated: 3, asOf: '2026-10-29T22:00:00.000Z' });
});
afterEach(() => vi.unstubAllEnvs());

describe('scheduled price refresh', () => {
  it('rejects missing, incorrect, and same-length incorrect credentials before refreshing', async () => {
    for (const authorization of [undefined, 'Bearer wrong', `Bearer ${'x'.repeat(secret.length)}`]) {
      const response = await GET(request(authorization));
      expect(response.status).toBe(401);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(mocks.refreshPrices).not.toHaveBeenCalled();
  });

  it('fails closed when the cron secret is missing', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(request('Bearer '))).status).toBe(401);
    expect(mocks.refreshPrices).not.toHaveBeenCalled();
  });

  it('refreshes quotes for an authorized cron request', async () => {
    const response = await GET(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ updated: 3, asOf: '2026-10-29T22:00:00.000Z' });
    expect(mocks.refreshPrices).toHaveBeenCalledOnce();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('reports a refresh failure without exposing provider or database error details', async () => {
    mocks.refreshPrices.mockRejectedValue(new Error('private provider error details'));
    const response = await GET(request(`Bearer ${secret}`));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Price refresh failed' });
  });

  it('lets only the exact cron route reach its own authorization check without a login redirect', async () => {
    const response = await proxy(new NextRequest('https://example.test/api/cron/prices'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(mocks.verifySessionToken).not.toHaveBeenCalled();
    expect((await GET(request())).status).toBe(401);
    for (const path of ['/transactions', '/api/cron/prices/other', '/api/cron/other']) {
      const guarded = await proxy(new NextRequest(`https://example.test${path}`));
      expect(guarded.status).toBe(307);
      expect(new URL(guarded.headers.get('location')!).pathname).toBe('/login');
    }
  });
});
