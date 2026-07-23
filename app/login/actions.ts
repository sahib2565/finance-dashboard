'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  createSessionToken,
  getCredentials,
} from '@/lib/auth';

export type LoginState = { error?: string };

/** Only accept same-origin relative paths (e.g. "/spending"), never absolute or protocol-relative URLs. */
function safeNext(raw: unknown): string {
  const next = String(raw ?? '');
  if (next.startsWith('/') && !next.startsWith('//')) return next;
  return '/';
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = safeNext(formData.get('next'));

  const creds = getCredentials();
  if (username !== creds.username || password !== creds.password) {
    return { error: 'Invalid username or password.' };
  }

  const token = await createSessionToken(username);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    // The app is self-hosted over plain HTTP (localhost / LAN), so a `Secure` cookie would be
    // dropped by the browser and re-prompt on every navigation. Only opt in behind real HTTPS
    // by setting AUTH_COOKIE_SECURE=true.
    secure: process.env.AUTH_COOKIE_SECURE === 'true',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  });

  redirect(next);
}

export async function logout(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect('/login');
}
