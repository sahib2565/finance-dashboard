import { describe, expect, it } from 'vitest';

import { computeMonteCarloBands, computeProjection, percentile } from '@/lib/server/projection';
import type { ProjectionInput } from '@/lib/types';

/**
 * Closed-form future value of the same model:
 *   value_{m} = value_{m-1} * (1 + r) + PMT       (contribution at end of each month)
 *   => FV = PV*(1+r)^n + PMT * ((1+r)^n - 1) / r   (ordinary annuity)
 */
function closedFormFV(
  pvMinor: number,
  annualReturnPct: number,
  pmtMinor: number,
  years: number,
): number {
  const r = annualReturnPct / 100 / 12;
  const n = years * 12;
  if (r === 0) return pvMinor + pmtMinor * n;
  const growth = Math.pow(1 + r, n);
  return pvMinor * growth + pmtMinor * ((growth - 1) / r);
}

describe('projection: deterministic compounding', () => {
  it('year 0 is the starting value', () => {
    const input: ProjectionInput = {
      currentValueMinor: 1_000_000,
      annualReturnPct: 7,
      monthlyContributionMinor: 50_000,
      horizonYears: 10,
    };
    const res = computeProjection(input);
    expect(res.points[0]).toMatchObject({
      year: 0,
      valueMinor: 1_000_000,
      contributedMinor: 1_000_000,
    });
  });

  it('matches the closed-form future-value formula (within rounding)', () => {
    const input: ProjectionInput = {
      currentValueMinor: 1_000_000, // $10,000
      annualReturnPct: 7,
      monthlyContributionMinor: 50_000, // $500/mo
      horizonYears: 30,
    };
    const res = computeProjection(input);
    const expected = closedFormFV(
      input.currentValueMinor,
      input.annualReturnPct,
      input.monthlyContributionMinor,
      input.horizonYears,
    );
    // Per-year integer rounding introduces only sub-unit drift; allow a tiny tolerance.
    expect(Math.abs(res.finalValueMinor - expected)).toBeLessThan(2);
  });

  it('matches the closed form with zero return (pure contributions)', () => {
    const input: ProjectionInput = {
      currentValueMinor: 0,
      annualReturnPct: 0,
      monthlyContributionMinor: 100_00,
      horizonYears: 5,
    };
    const res = computeProjection(input);
    expect(res.finalValueMinor).toBe(100_00 * 60);
    expect(res.totalContributedMinor).toBe(100_00 * 60);
    expect(res.totalGrowthMinor).toBe(0);
  });

  it('records one point per year plus year 0', () => {
    const res = computeProjection({
      currentValueMinor: 100,
      annualReturnPct: 5,
      monthlyContributionMinor: 0,
      horizonYears: 10,
    });
    expect(res.points).toHaveLength(11);
    expect(res.points.map((p) => p.year)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('tracks total contributed and growth = final − contributed', () => {
    const input: ProjectionInput = {
      currentValueMinor: 500_000,
      annualReturnPct: 6,
      monthlyContributionMinor: 20_000,
      horizonYears: 20,
    };
    const res = computeProjection(input);
    expect(res.totalContributedMinor).toBe(500_000 + 20_000 * 12 * 20);
    expect(res.totalGrowthMinor).toBe(res.finalValueMinor - res.totalContributedMinor);
  });
});

describe('projection: percentile helper', () => {
  it('interpolates correctly', () => {
    const s = [10, 20, 30, 40, 50];
    expect(percentile(s, 0)).toBe(10);
    expect(percentile(s, 1)).toBe(50);
    expect(percentile(s, 0.5)).toBe(30);
    expect(percentile(s, 0.25)).toBe(20);
  });

  it('handles empty and singleton arrays', () => {
    expect(percentile([], 0.5)).toBe(0);
    expect(percentile([42], 0.9)).toBe(42);
  });
});

describe('projection: Monte Carlo', () => {
  const input: ProjectionInput = {
    currentValueMinor: 1_000_000,
    annualReturnPct: 7,
    monthlyContributionMinor: 50_000,
    horizonYears: 10,
    volatilityPct: 15,
    monteCarlo: true,
  };

  it('is deterministic across runs with the same seed (stable percentiles)', () => {
    const a = computeMonteCarloBands(input);
    const b = computeMonteCarloBands(input);
    for (const [year, band] of a) {
      expect(b.get(year)).toEqual(band);
    }
  });

  it('orders p10 <= p50 <= p90 at every year', () => {
    const bands = computeMonteCarloBands(input);
    for (const band of bands.values()) {
      expect(band.p10).toBeLessThanOrEqual(band.p50);
      expect(band.p50).toBeLessThanOrEqual(band.p90);
    }
  });

  it('with zero volatility, all percentiles equal the deterministic path', () => {
    const noVol: ProjectionInput = { ...input, volatilityPct: 0 };
    const bands = computeMonteCarloBands(noVol);
    const deterministic = computeProjection({ ...noVol, monteCarlo: false });
    for (const point of deterministic.points) {
      const band = bands.get(point.year)!;
      // mulberry path with 0 vol reduces to the deterministic recurrence.
      expect(band.p50).toBe(point.valueMinor);
      expect(band.p10).toBe(point.valueMinor);
      expect(band.p90).toBe(point.valueMinor);
    }
  });

  it('attaches p10/p50/p90 to points when monteCarlo is set', () => {
    const res = computeProjection(input);
    for (const point of res.points) {
      expect(point.p10).toBeDefined();
      expect(point.p50).toBeDefined();
      expect(point.p90).toBeDefined();
    }
  });
});
