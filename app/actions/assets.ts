'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/server/session';
import * as assets from '@/lib/server/assets';
import type { AssetInput } from '@/lib/types';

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
