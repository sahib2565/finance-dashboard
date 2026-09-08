import { describe, expect, it } from 'vitest';
import { spendingPeriod } from '@/lib/spending-period';
import { monthlyTrend, monthsBetween } from '@/lib/server/analytics';

describe('yearly spending', () => {
  it('includes Jan 1 and Dec 31 and excludes the adjacent years', () => {
    const { range } = spendingPeriod({ year: '2026' }, ['2026-08']);
    expect(range).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    const rows = ['2025-12-31', '2026-01-01', '2026-06-15', '2026-12-31', '2027-01-01'].map(txnDate => ({
      txnDate, amountMinor: 100, type: 'debit' as const, categoryId: null, description: 'test', isPersonal: true,
    }));
    const selected = rows.filter(t => t.txnDate >= range.from && t.txnDate <= range.to);
    expect(selected).toHaveLength(3);
    const buckets = monthlyTrend(selected);
    expect(monthsBetween(range.from, range.to)).toHaveLength(12);
    expect(buckets.get('2026-12')?.spend).toBe(100);
  });
  it('allows empty years without silently showing another year', () => {
    expect(spendingPeriod({ year: '2027' }, ['2026-08']).value).toBe('2027');
  });
  it('prioritizes year when both filters are supplied', () => {
    expect(spendingPeriod({ year: '2027', month: '2026-08' }, []).mode).toBe('year');
  });
  it('keeps monthly mode and leap-year boundaries', () => {
    expect(spendingPeriod({ month: '2028-02' }, []).range.to).toBe('2028-02-29');
    expect(spendingPeriod({ month: '2027-02' }, []).range.to).toBe('2027-02-28');
  });
  it('falls back safely for invalid URL filters', () => {
    expect(spendingPeriod({ year: 'oops', month: '2026-13' }, ['2026-08']).value).toBe('2026-08');
  });
});
