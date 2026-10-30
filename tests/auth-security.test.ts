import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionToken, credentialsMatch, getCredentials, secureSessionCookie, SESSION_MAX_AGE_SEC, verifySessionToken } from '@/lib/auth';
import { safeNext } from '@/lib/safe-redirect';

beforeEach(() => {
  vi.stubEnv('AUTH_USERNAME', 'test-owner');
  vi.stubEnv('AUTH_PASSWORD', 'a-unique-test-password');
  vi.stubEnv('AUTH_SECRET', 'test-secret-with-more-than-32-characters');
  vi.stubEnv('VERCEL', '');
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('session security', () => {
  it('rejects absent and development credentials in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const key of ['AUTH_USERNAME', 'AUTH_PASSWORD', 'AUTH_SECRET']) {
      const original = process.env[key]!;
      vi.stubEnv(key, '');
      expect(() => getCredentials()).toThrow('Configure AUTH');
      await expect(createSessionToken('test-owner')).rejects.toThrow('Configure AUTH');
      vi.stubEnv(key, original);
    }
    vi.stubEnv('AUTH_PASSWORD', 'ee92827');
    expect(() => getCredentials()).toThrow();
    vi.stubEnv('AUTH_PASSWORD', 'a-unique-test-password');
    vi.stubEnv('AUTH_SECRET', 'fd-dev-secret-change-me');
    expect(() => getCredentials()).toThrow();
  });

  it('accepts a valid session and rejects tampered, malformed and oversized cookies', async () => {
    const token = await createSessionToken('test-owner');
    expect(await verifySessionToken(token)).toBe(true);
    for (const bad of [undefined, '', 'broken', token.replace(/^./, 'x'), token + 'x', 'a'.repeat(3000)]) {
      expect(await verifySessionToken(bad)).toBe(false);
    }
    await expect(createSessionToken('someone-else')).rejects.toThrow('Invalid session user');
  });

  it('rejects a token signed with the old public fallback key', async () => {
    const payload = Buffer.from(JSON.stringify({ u: 'test-owner', exp: 9999999999 })).toString('base64url');
    const sig = createHmac('sha256', 'fd-dev-secret-change-me').update(payload).digest('base64url');
    expect(await verifySessionToken(`${payload}.${sig}`)).toBe(false);
  });

  it.each(['AUTH_USERNAME', 'AUTH_PASSWORD', 'AUTH_SECRET'])('revokes existing sessions after changing %s', async key => {
    const token = await createSessionToken('test-owner');
    vi.stubEnv(key, process.env[key] + '-changed');
    expect(await verifySessionToken(token)).toBe(false);
  });

  it('expires sessions at the fixed deadline', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-30T12:00:00Z'));
    const token = await createSessionToken('test-owner');
    vi.advanceTimersByTime(SESSION_MAX_AGE_SEC * 1000);
    expect(await verifySessionToken(token)).toBe(false);
  });

  it('requires both credentials and always marks production cookies Secure', () => {
    expect(credentialsMatch('test-owner', 'a-unique-test-password')).toBe(true);
    expect(credentialsMatch('wrong', 'a-unique-test-password')).toBe(false);
    expect(credentialsMatch('test-owner', 'wrong')).toBe(false);
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('AUTH_COOKIE_SECURE', 'false');
    expect(secureSessionCookie()).toBe(true);
    vi.stubEnv('NODE_ENV', 'development'); expect(secureSessionCookie()).toBe(false);
    vi.stubEnv('VERCEL', '1'); expect(secureSessionCookie()).toBe(true);
  });
});

describe('login redirect safety', () => {
  it.each(['/\\example.invalid/', '//example.invalid', '/\t/example.invalid', '/\n/example.invalid', 'https://example.invalid', '/a/..//example.invalid', ['/settings'], null])('rejects an unsafe destination: %j', value => {
    expect(safeNext(value)).toBe('/');
  });
  it.each(['/', '/settings', '/transactions?search=coffee%20shop', '/spending#summary'])('preserves local destination %s', value => {
    expect(safeNext(value)).toBe(value);
  });
});
