import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'fd_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30;

// Read at request time so builds and database workers do not require login secrets.
// There are deliberately no development defaults, even outside production.
function getAuthConfig() {
  const username = process.env.AUTH_USERNAME?.trim();
  const password = process.env.AUTH_PASSWORD;
  const secret = process.env.AUTH_SECRET;
  if (!username || username.length > 128 || !password || password.length < 12 ||
      password.length > 1024 || !secret || secret.length < 32 ||
      password === 'ee92827' || secret === 'fd-dev-secret-change-me') {
    throw new Error('Configure AUTH_USERNAME, AUTH_PASSWORD (12+ characters), and AUTH_SECRET (32+ characters).');
  }
  return { username, password, secret };
}

export function getCredentials(): { username: string; password: string } {
  const { username, password } = getAuthConfig();
  return { username, password };
}

export function credentialsMatch(username: string, password: string): boolean {
  const expected = getCredentials();
  const digest = (u: string, p: string) => createHash('sha256').update(JSON.stringify([u, p])).digest();
  return timingSafeEqual(digest(username, password), digest(expected.username, expected.password));
}

function signingKey() {
  const { username, password, secret } = getAuthConfig();
  // Changing any credential invalidates existing sessions. The password is never
  // included in the cookie; only a key derived with the independent secret is used.
  return createHmac('sha256', secret).update(JSON.stringify([username, password])).digest();
}

export function secureSessionCookie(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ||
    process.env.AUTH_COOKIE_SECURE === 'true';
}

export async function createSessionToken(username: string): Promise<string> {
  if (username !== getCredentials().username) throw new Error('Invalid session user');
  const iat = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ v: 1, u: username, iat, exp: iat + SESSION_MAX_AGE_SEC })).toString('base64url');
  const signature = createHmac('sha256', signingKey()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token || token.length > 2048 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
  try {
    const [payload, signature] = token.split('.');
    const expected = createHmac('sha256', signingKey()).update(payload).digest();
    if (!timingSafeEqual(Buffer.from(signature, 'base64url'), expected)) return false;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    return data?.v === 1 && data.u === getCredentials().username &&
      Number.isSafeInteger(data.iat) && Number.isSafeInteger(data.exp) &&
      data.iat <= now && data.exp > now && data.exp === data.iat + SESSION_MAX_AGE_SEC;
  } catch {
    return false;
  }
}
