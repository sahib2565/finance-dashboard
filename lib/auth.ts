/**
 * Minimal single-user session auth (no external library), edge-safe.
 *
 * A session is a signed token `payload.sig` where sig = HMAC-SHA256(payload, AUTH_SECRET)
 * and payload = base64url(JSON({ u, exp })). Verified in middleware (edge) and set/cleared
 * by server actions (node). Credentials come from env with the requested defaults so the
 * gate works out of the box; override them (and AUTH_SECRET) in production.
 */

export const SESSION_COOKIE = 'fd_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

function envOr(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.length > 0 ? v : fallback;
}

export function getCredentials(): { username: string; password: string } {
  return {
    username: envOr('AUTH_USERNAME', 'ee92827'),
    password: envOr('AUTH_PASSWORD', 'ee92827'),
  };
}

function getSecret(): string {
  return envOr('AUTH_SECRET', 'fd-dev-secret-change-me');
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const norm = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 ? 4 - (norm.length % 4) : 0;
  const bin = atob(norm + '='.repeat(pad));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

/** Constant-time-ish string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function createSessionToken(username: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC;
  const payload = toBase64Url(encoder.encode(JSON.stringify({ u: username, exp })));
  const sig = await hmac(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot < 1) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expected = await hmac(payload);
  if (!safeEqual(sig, expected)) return false;

  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return typeof data?.exp === 'number' && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
