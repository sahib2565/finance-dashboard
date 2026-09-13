import Decimal from 'decimal.js';
import { z } from 'zod';
import { convertMinor } from '@/lib/currency';
import type { AssetView, AssetsSummary } from '@/lib/types';

export const assetInputSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  valueMinor: z.number().int().nonnegative().max(100_000_000_000_000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  annualChangePct: z.number().finite().min(-100).max(1000)
    .refine(n => new Decimal(n).decimalPlaces() <= 3, 'Use at most three decimal places'),
  valuationDate: z.iso.date().refine(date => date <= new Date().toISOString().slice(0, 10), 'Valuation date cannot be in the future'),
  notes: z.string().trim().max(2000).nullable().optional(),
});

function safeMinor(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Asset estimate exceeds the supported value range');
  return value;
}

/** Constant annual growth/depreciation; elapsed UTC calendar days / 365.25 years.
 * Values are estimates, never written back over the user's original valuation.
 */
export function estimateAsset(asset: Pick<AssetView, 'valueMinor' | 'annualChangePct' | 'valuationDate'>, asOf: string) {
  const start = z.iso.date().parse(asset.valuationDate);
  const end = z.iso.date().parse(asOf);
  if (!Number.isSafeInteger(asset.valueMinor) || asset.valueMinor < 0 ||
      !Number.isFinite(asset.annualChangePct) || asset.annualChangePct < -100 || asset.annualChangePct > 1000) {
    throw new Error('Invalid asset valuation');
  }
  const days = Math.max(0, (Date.parse(end) - Date.parse(start)) / 86_400_000);
  const years = new Decimal(days).div('365.25');
  const multiplier = new Decimal(1).plus(new Decimal(asset.annualChangePct).div(100));
  const current = new Decimal(asset.valueMinor).times(multiplier.pow(years));
  return {
    estimatedValueMinor: safeMinor(current.round().toNumber()),
    nextYearValueMinor: safeMinor(current.times(multiplier).round().toNumber()),
  };
}

export function summarizeAssets(rows: AssetView[], currency: string, rates: Record<string, number>, asOf: string, fxAsOf: string | null = null): AssetsSummary {
  const assets = rows.map(asset => {
    const estimate = estimateAsset(asset, asOf);
    return {
      ...asset, ...estimate,
      baseValueMinor: safeMinor(convertMinor(estimate.estimatedValueMinor, asset.currency, currency, rates)),
      baseNextYearValueMinor: safeMinor(convertMinor(estimate.nextYearValueMinor, asset.currency, currency, rates)),
    };
  });
  const totalValueMinor = safeMinor(assets.reduce((sum, a) => sum + a.baseValueMinor, 0));
  const nextYearValueMinor = safeMinor(assets.reduce((sum, a) => sum + a.baseNextYearValueMinor, 0));
  return { currency, asOf, fxAsOf, assets, totalValueMinor, nextYearValueMinor, annualChangeMinor: nextYearValueMinor - totalValueMinor };
}
