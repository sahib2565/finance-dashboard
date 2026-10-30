import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ limit: vi.fn(), match: vi.fn(), token: vi.fn(), set: vi.fn(), redirect: vi.fn() }));
vi.mock('@/lib/server/login-limit', () => ({ consumeLoginAttempt: mocks.limit }));
vi.mock('@/lib/auth', () => ({ SESSION_COOKIE: 'fd_session', SESSION_MAX_AGE_SEC: 100, credentialsMatch: mocks.match, createSessionToken: mocks.token, secureSessionCookie: () => true }));
vi.mock('next/headers', () => ({ cookies: async () => ({ set: mocks.set }) }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
import { login } from '@/app/login/actions';
const form = (next = '/settings') => {
  const data = new FormData(); data.set('username', 'owner'); data.set('password', 'test-password'); data.set('next', next); return data;
};
beforeEach(() => {
  vi.resetAllMocks(); mocks.limit.mockResolvedValue(true); mocks.match.mockReturnValue(true); mocks.token.mockResolvedValue('signed');
  mocks.redirect.mockImplementation(() => { throw new Error('REDIRECT'); });
});
describe('login action security', () => {
  it('does not check credentials or set cookies once the limit is exhausted', async () => {
    mocks.limit.mockResolvedValue(false);
    expect((await login({}, form())).error).toContain('Too many');
    expect(mocks.match).not.toHaveBeenCalled(); expect(mocks.set).not.toHaveBeenCalled();
  });
  it('fails closed when the limiter database is unavailable', async () => {
    mocks.limit.mockRejectedValue(new Error('private database failure'));
    expect((await login({}, form())).error).toContain('temporarily unavailable');
    expect(mocks.match).not.toHaveBeenCalled(); expect(mocks.set).not.toHaveBeenCalled();
  });
  it('rejects incorrect credentials without minting a session', async () => {
    mocks.match.mockReturnValue(false);
    expect((await login({}, form())).error).toContain('Invalid'); expect(mocks.token).not.toHaveBeenCalled();
  });
  it('sets a secure HttpOnly session and normalizes the return URL on success', async () => {
    await expect(login({}, form('/\\example.invalid'))).rejects.toThrow('REDIRECT');
    expect(mocks.set).toHaveBeenCalledWith('fd_session', 'signed', expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' }));
    expect(mocks.redirect).toHaveBeenCalledWith('/');
  });
});
