import { NextResponse, type NextRequest } from 'next/server';

import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

/**
 * Guard every route (pages + server actions) behind the single-user session.
 * The login page receives security headers; static assets and samples are excluded.
 *
 * Renamed from `middleware.ts` per Next.js 16 (the `middleware` convention is
 * deprecated in favour of `proxy`). Proxy uses the Node.js runtime for HMAC
 * verification and request-specific security headers.
 */
export async function proxy(req: NextRequest) {
  // Vercel cron uses its own bearer secret, checked by this exact route handler.
  if (req.nextUrl.pathname === '/api/cron/prices') return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Charts and UI primitives use inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (req.nextUrl.pathname === '/login' || await verifySessionToken(token)) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
    return response;
  }

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  // Remember where the user was headed so login can send them back there
  // instead of always dropping them on the overview page.
  const dest = req.nextUrl.pathname + req.nextUrl.search;
  if (dest && dest !== '/') url.searchParams.set('next', dest);
  const response = NextResponse.redirect(url);
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|samples/).*)'],
};
