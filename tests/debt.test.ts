import { describe, expect, it } from 'vitest';

import {
  monthlyRateFromTaeg,
  monthsElapsed,
  presentValueMinor,
  toDebtView,
} from '@/lib/server/debt';

describe('debt: monthlyRateFromTaeg', () => {
  it('is 0 for non-positive TAEG', () => {
    expect(monthlyRateFromTaeg(0)).toBe(0);
    expect(monthlyRateFromTaeg(-5)).toBe(0);
  });
  it('compounds back to the annual rate over 12 months', () => {
    const i = monthlyRateFromTaeg(12);
    expect(Math.pow(1 + i, 12) - 1).toBeCloseTo(0.12, 10);
  });
});

describe('debt: presentValueMinor', () => {
  it('with no interest, PV = payment × months', () => {
    expect(presentValueMinor(10000, 0, 24)).toBe(240000);
  });
  it('with interest, PV is less than the gross total but positive', () => {
    const pv = presentValueMinor(10000, 8, 24); // €100/mo, 8% TAEG, 24 mo
    expect(pv).toBeLessThan(240000);
    expect(pv).toBeGreaterThan(0);
  });
  it('is 0 for zero months or zero payment', () => {
    expect(presentValueMinor(10000, 8, 0)).toBe(0);
    expect(presentValueMinor(0, 8, 24)).toBe(0);
  });
});

describe('debt: monthsElapsed', () => {
  const start = '2025-01-15';
  it('counts whole months since the start, never negative', () => {
    expect(monthsElapsed(start, new Date('2025-01-20'))).toBe(0);
    expect(monthsElapsed(start, new Date('2025-02-14'))).toBe(0); // anniversary not reached
    expect(monthsElapsed(start, new Date('2025-02-15'))).toBe(1);
    expect(monthsElapsed(start, new Date('2025-07-15'))).toBe(6);
    expect(monthsElapsed(start, new Date('2024-12-01'))).toBe(0); // before start
  });
});

describe('debt: toDebtView', () => {
  const base = {
    id: 'd1',
    name: 'Car loan',
    monthlyPaymentMinor: 30000, // €300/mo
    taeg: 8,
    monthsTotal: 24,
    startDate: '2025-01-10',
    currency: 'EUR',
  };

  it('computes the total sum and splits principal vs interest', () => {
    const v = toDebtView(base, new Date('2025-01-10'));
    expect(v.totalSumMinor).toBe(720000); // 300 × 24
    expect(v.principalMinor).toBeLessThan(v.totalSumMinor);
    expect(v.totalInterestMinor).toBe(v.totalSumMinor - v.principalMinor);
    expect(v.monthsPaid).toBe(0);
    expect(v.remainingMinor).toBe(720000);
    expect(v.completionPct).toBe(0);
  });

  it('auto-advances completion as months elapse', () => {
    const v = toDebtView(base, new Date('2025-07-10')); // 6 months later
    expect(v.monthsPaid).toBe(6);
    expect(v.monthsRemaining).toBe(18);
    expect(v.paidMinor).toBe(180000); // 6 × 300
    expect(v.remainingMinor).toBe(540000);
    expect(v.completionPct).toBeCloseTo(0.25, 10);
  });

  it('clamps at full completion after the term ends', () => {
    const v = toDebtView(base, new Date('2030-01-10'));
    expect(v.monthsPaid).toBe(24);
    expect(v.monthsRemaining).toBe(0);
    expect(v.remainingMinor).toBe(0);
    expect(v.completionPct).toBe(1);
  });

  it('sets payoffDate to startDate + monthsTotal', () => {
    const v = toDebtView(base, new Date('2025-01-10'));
    expect(v.payoffDate).toBe('2027-01-10');
  });
});
