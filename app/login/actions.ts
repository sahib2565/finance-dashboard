'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  createSessionToken,
  credentialsMatch,
  secureSessionCookie,
} from '@/lib/auth';
import { safeNext } from '@/lib/safe-redirect';
import { consumeLoginAttempt } from '@/lib/server/login-limit';

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = safeNext(formData.get('next'));

  try {
    if (!await consumeLoginAttempt()) {
      return { error: 'Too many sign-in attempts. Please try again in 15 minutes.' };
    }
    if (username.length > 128 || password.length > 1024 || !credentialsMatch(username, password)) {
      return { error: 'Invalid username or password.' };
    }
  } catch {
    // Missing configuration or an unavailable limiter must never allow sign-in.
    return { error: 'Sign-in is temporarily unavailable. Please try again later.' };
  }

  const token = await createSessionToken(username);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureSessionCookie(),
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
