import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('@/lib/auth', () => ({ SESSION_COOKIE: 'fd_session', verifySessionToken: async () => false }));
import { proxy } from '@/proxy';
afterEach(() => vi.unstubAllEnvs());
describe('page security headers', () => {
  it('provides a fresh script nonce on the public login page and overwrites inbound nonces', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const make = () => proxy(new NextRequest('https://example.test/login', { headers: { 'x-nonce': 'attacker' } }));
    const a = await make(), b = await make();
    const csp = a.headers.get('Content-Security-Policy')!;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval'); expect(csp).not.toContain('attacker');
    expect(csp).not.toBe(b.headers.get('Content-Security-Policy'));
    expect(a.headers.get('x-middleware-request-x-nonce')).toBeTruthy();
  });
  it('does not treat a login-prefix route as public', async () => {
    const response = await proxy(new NextRequest('https://example.test/login-admin'));
    expect(response.status).toBe(307); expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
