import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

export async function requireSession(): Promise<void> {
  const store = await cookies();
  if (!await verifySessionToken(store.get(SESSION_COOKIE)?.value)) throw new Error('Please sign in');
}
