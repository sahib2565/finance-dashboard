import { describe, expect, it, vi, afterEach } from 'vitest';
import { assetInputSchema, estimateAsset, summarizeAssets } from '@/lib/assets';
import type { AssetView } from '@/lib/types';

const asset: AssetView = {
  id: 'e68471ef-9834-4d70-8d5b-11d6c7768697', name: 'Car', valueMinor: 2_000_000,
  annualChangePct: -10, valuationDate: '2024-01-01', currency: 'EUR', notes: null,
};
afterEach(() => vi.useRealTimers());

describe('asset estimates', () => {
  it('retains entered value on valuation date and depreciates next year', () => {
    expect(estimateAsset(asset, '2024-01-01')).toEqual({ estimatedValueMinor: 2_000_000, nextYearValueMinor: 1_800_000 });
  });
  it('compounds over four actual calendar years, including leap day', () => {
    expect(estimateAsset(asset, '2028-01-01').estimatedValueMinor).toBe(1_312_200);
    expect(estimateAsset({ ...asset, annualChangePct: 10 }, '2028-01-01').estimatedValueMinor).toBe(2_928_200);
  });
  it('estimates partial years and does not extrapolate backwards', () => {
    const result = estimateAsset(asset, '2024-07-01').estimatedValueMinor;
    expect(result).toBeGreaterThan(1_800_000);
    expect(result).toBeLessThan(2_000_000);
    expect(estimateAsset(asset, '2023-12-31').estimatedValueMinor).toBe(2_000_000);
  });
  it('handles zero value, no change and total depreciation without NaN or negative values', () => {
    expect(estimateAsset({ ...asset, valueMinor: 0 }, '2028-01-01').nextYearValueMinor).toBe(0);
    expect(estimateAsset({ ...asset, annualChangePct: 0 }, '2028-01-01').estimatedValueMinor).toBe(2_000_000);
    expect(estimateAsset({ ...asset, annualChangePct: -100 }, '2024-01-01')).toEqual({ estimatedValueMinor: 2_000_000, nextYearValueMinor: 0 });
    expect(estimateAsset({ ...asset, annualChangePct: -100 }, '2024-01-02').estimatedValueMinor).toBe(0);
  });
  it('rejects overflow and invalid date/rate inputs', () => {
    expect(() => estimateAsset({ ...asset, annualChangePct: 1000 }, '2100-01-01')).toThrow();
    expect(() => estimateAsset({ ...asset, annualChangePct: -101 }, '2024-01-01')).toThrow();
    expect(() => estimateAsset(asset, '2026-02-30')).toThrow();
  });
});

describe('asset summary currency and precision', () => {
  it('converts currencies before adding to net worth, preserving stored valuations', () => {
    const rows = [asset, { ...asset, id: 'second', valueMinor: 120_000, currency: 'USD', annualChangePct: 10 }];
    const result = summarizeAssets(rows, 'EUR', { USD: 1.2 }, '2024-01-01', '2024-01-01');
    expect(result.totalValueMinor).toBe(2_100_000);
    expect(result.nextYearValueMinor).toBe(1_910_000);
    expect(result.annualChangeMinor).toBe(-190_000);
    expect(result.assets[1].valueMinor).toBe(120_000);
    expect(result.assets[1].currency).toBe('USD');
    expect(rows[0]).toEqual(asset);
  });
  it('rejects missing FX and handles an empty collection', () => {
    expect(() => summarizeAssets([{ ...asset, currency: 'USD' }], 'EUR', {}, '2024-01-01')).toThrow('Exchange rate unavailable');
    expect(summarizeAssets([], 'EUR', {}, '2024-01-01').totalValueMinor).toBe(0);
  });
});

describe('asset input validation', () => {
  it('normalizes names/currencies/notes and permits a zero-value asset', () => {
    const result = assetInputSchema.parse({ ...asset, name: '  Car  ', valueMinor: 0, currency: 'eur', notes: '  Paid off  ' });
    expect(result).toMatchObject({ name: 'Car', valueMinor: 0, currency: 'EUR', notes: 'Paid off' });
  });
  it.each([
    { name: ' ' }, { name: 'x'.repeat(121) }, { valueMinor: -1 }, { valueMinor: 1.5 },
    { valueMinor: Number.MAX_SAFE_INTEGER }, { annualChangePct: Infinity }, { annualChangePct: NaN },
    { annualChangePct: -100.001 }, { annualChangePct: 1000.001 }, { annualChangePct: 0.0001 },
    { currency: 'EU' }, { valuationDate: '2026-02-30' }, { notes: 'x'.repeat(2001) }, { id: 'invalid' },
  ])('rejects invalid field values %j', invalid => {
    expect(assetInputSchema.safeParse({ ...asset, ...invalid }).success).toBe(false);
  });
  it('rejects future valuations while allowing today', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-09-13T12:00:00Z'));
    expect(assetInputSchema.safeParse({ ...asset, valuationDate: '2026-09-14' }).success).toBe(false);
    expect(assetInputSchema.safeParse({ ...asset, valuationDate: '2026-09-13' }).success).toBe(true);
  });
});
