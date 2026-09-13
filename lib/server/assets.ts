import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { assets } from '@/lib/db/schema';
import { assetInputSchema, estimateAsset, summarizeAssets } from '@/lib/assets';
import { getFxRates } from '@/lib/market/fx';
import { getSettings } from './settings';
import type { AssetInput, AssetView, AssetsSummary } from '@/lib/types';

export async function listAssets(): Promise<AssetView[]> {
  const rows = await db.select().from(assets).orderBy(assets.createdAt, assets.id);
  return rows.map(row => ({
    id: row.id, name: row.name, valueMinor: row.valueMinor, currency: row.currency,
    annualChangePct: Number(row.annualChangePct), valuationDate: row.valuationDate, notes: row.notes,
  }));
}

export async function getAssetsSummary(baseCurrency?: string): Promise<AssetsSummary> {
  const currency = baseCurrency ?? (await getSettings()).baseCurrency;
  const rows = await listAssets();
  const fx = await getFxRates(currency, rows.map(a => a.currency));
  return summarizeAssets(rows, currency, fx.rates, new Date().toISOString().slice(0, 10), fx.asOf);
}

export async function upsertAsset(input: AssetInput): Promise<{ id: string }> {
  const { id, ...parsed } = assetInputSchema.parse(input);
  // Reject estimates that already overflow, before they can make the dashboard unavailable.
  estimateAsset(parsed, new Date().toISOString().slice(0, 10));
  const values = { ...parsed, annualChangePct: String(parsed.annualChangePct), notes: parsed.notes || null, updatedAt: new Date() };
  if (id) {
    const [row] = await db.update(assets).set(values).where(eq(assets.id, id)).returning({ id: assets.id });
    if (!row) throw new Error('Asset no longer exists');
    return row;
  }
  const [row] = await db.insert(assets).values(values).returning({ id: assets.id });
  return row!;
}

export async function deleteAsset(id: string): Promise<void> {
  await db.delete(assets).where(eq(assets.id, z.uuid().parse(id)));
}
