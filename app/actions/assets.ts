'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';
import * as assets from '@/lib/server/assets';
import type { AssetInput } from '@/lib/types';

async function requireSession() {
  const store = await cookies();
  if (!await verifySessionToken(store.get(SESSION_COOKIE)?.value)) throw new Error('Please sign in');
}

export async function listAssets() {
  await requireSession();
  return assets.listAssets();
}

export async function getAssetsSummary() {
  await requireSession();
  return assets.getAssetsSummary();
}

export async function upsertAsset(input: AssetInput) {
  await requireSession();
  const result = await assets.upsertAsset(input);
  revalidatePath('/assets');
  revalidatePath('/');
  return result;
}

export async function deleteAsset(id: string) {
  await requireSession();
  await assets.deleteAsset(id);
  revalidatePath('/assets');
  revalidatePath('/');
}
