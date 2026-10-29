import { NextResponse, type NextRequest } from 'next/server';

import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

/**
 * Guard every route (pages + server actions) behind the single-user session.
 * The login page, Next static assets, and the public /samples files are excluded.
 *
 * Renamed from `middleware.ts` per Next.js 16 (the `middleware` convention is
 * deprecated in favour of `proxy`). Proxy defaults to the Node.js runtime, which
 * is fine here — session verification uses Web Crypto, available in that runtime.
 */
export async function proxy(req: NextRequest) {
  // Vercel cron uses its own bearer secret, checked by this exact route handler.
  if (req.nextUrl.pathname === '/api/cron/prices') return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (await verifySessionToken(token)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  // Remember where the user was headed so login can send them back there
  // instead of always dropping them on the overview page.
  const dest = req.nextUrl.pathname + req.nextUrl.search;
  if (dest && dest !== '/') url.searchParams.set('next', dest);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!login|_next/static|_next/image|favicon.ico|samples/).*)'],
};
