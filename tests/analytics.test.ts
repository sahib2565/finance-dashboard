import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns';
import { describe, expect, it } from 'vitest';

import {
  cumulativeNetCashflow,
  deltaPct,
  excludeFamilyAndTransfers,
  lastNMonths,
  monthlyTrend,
  monthsBetween,
  resolveRange,
  spendByCategory,
  sumIncome,
  sumSpend,
  type TxnFact,
} from '@/lib/server/analytics';

const fixture: TxnFact[] = [
  { txnDate: '2026-03-14', amountMinor: 5420, type: 'debit', categoryId: 'groceries', description: 'WHOLE FOODS', isPersonal: true },
  { txnDate: '2026-03-15', amountMinor: 220000, type: 'credit', categoryId: 'income', description: 'PAYROLL', isPersonal: true },
  { txnDate: '2026-03-16', amountMinor: 1875, type: 'debit', categoryId: 'transport', description: 'UBER', isPersonal: true },
  { txnDate: '2026-04-02', amountMinor: 3000, type: 'debit', categoryId: 'groceries', description: 'TRADER JOES', isPersonal: true },
  { txnDate: '2026-04-15', amountMinor: 220000, type: 'credit', categoryId: 'income', description: 'PAYROLL', isPersonal: true },
  { txnDate: '2026-04-20', amountMinor: 999, type: 'debit', categoryId: null, description: 'UNKNOWN', isPersonal: true },
];

describe('analytics: sums match fixture exactly', () => {
  it('sumSpend = all debit amounts', () => {
    expect(sumSpend(fixture)).toBe(5420 + 1875 + 3000 + 999);
  });
  it('sumIncome = all credit amounts', () => {
    expect(sumIncome(fixture)).toBe(220000 + 220000);
  });
});

describe('analytics: deltaPct', () => {
  it('computes month-over-month fraction', () => {
    expect(deltaPct(120, 100)).toBeCloseTo(0.2, 10);
    expect(deltaPct(80, 100)).toBeCloseTo(-0.2, 10);
  });
  it('handles a zero prior month', () => {
    expect(deltaPct(0, 0)).toBe(0);
    expect(deltaPct(50, 0)).toBe(1);
  });
});

describe('analytics: spendByCategory', () => {
  it('groups debits by category id (credits ignored)', () => {
    const map = spendByCategory(fixture);
    expect(map.get('groceries')).toBe(5420 + 3000);
    expect(map.get('transport')).toBe(1875);
    expect(map.get(null)).toBe(999);
    expect(map.has('income')).toBe(false); // income is credit
  });
});

describe('analytics: monthlyTrend', () => {
  it('buckets by yyyy-MM with spend + income', () => {
    const trend = monthlyTrend(fixture);
    expect(trend.get('2026-03')).toEqual({ spend: 5420 + 1875, income: 220000 });
    expect(trend.get('2026-04')).toEqual({ spend: 3000 + 999, income: 220000 });
  });
});

describe('analytics: cumulativeNetCashflow', () => {
  it('accumulates income − spend across months', () => {
    const trend = monthlyTrend(fixture);
    const series = cumulativeNetCashflow(trend, ['2026-03', '2026-04']);
    const mar = 220000 - (5420 + 1875);
    const apr = mar + (220000 - (3000 + 999));
    expect(series[0]).toEqual({ date: '2026-03-01', valueMinor: mar });
    expect(series[1]).toEqual({ date: '2026-04-01', valueMinor: apr });
  });

  it('treats missing months as zero net change', () => {
    const trend = monthlyTrend(fixture);
    const series = cumulativeNetCashflow(trend, ['2026-01', '2026-02', '2026-03']);
    expect(series[0]!.valueMinor).toBe(0);
    expect(series[1]!.valueMinor).toBe(0);
    expect(series[2]!.valueMinor).toBe(220000 - (5420 + 1875));
  });
});

describe('analytics: date helpers', () => {
  it('lastNMonths returns N ascending yyyy-MM keys ending at the given month', () => {
    const months = lastNMonths(new Date('2026-06-23'), 3);
    expect(months).toEqual(['2026-04', '2026-05', '2026-06']);
  });

  it('lastNMonths crosses a year boundary', () => {
    expect(lastNMonths(new Date('2026-01-15'), 3)).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('monthsBetween is inclusive and ascending', () => {
    expect(monthsBetween('2026-03-14', '2026-06-01')).toEqual([
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
    ]);
  });

  it('monthsBetween returns a single month when from/to share a month', () => {
    expect(monthsBetween('2026-03-01', '2026-03-31')).toEqual(['2026-03']);
  });
});

describe('analytics: resolveRange', () => {
  it('defaults the upper bound to end-of-month, not today', () => {
    // Regression: capping at "today" dropped current-month transactions dated
    // later in the month (e.g. salary on the 3rd when today is the 2nd), making
    // the current month vanish from the spend-vs-income trend.
    const now = new Date();
    const { from, to } = resolveRange();
    expect(to).toBe(format(endOfMonth(now), 'yyyy-MM-dd'));
    expect(from).toBe(format(subMonths(startOfMonth(now), 11), 'yyyy-MM-dd'));
  });

  it('returns an explicit range unchanged', () => {
    expect(resolveRange({ from: '2026-08-01', to: '2026-08-31' })).toEqual({
      from: '2026-08-01',
      to: '2026-08-31',
    });
  });
});

describe('analytics: excludeFamilyAndTransfers', () => {
  it('excludes family debits/credits and transfers while keeping personal rows', () => {
    const mixed: TxnFact[] = [
      ...fixture,
      { txnDate: '2026-03-18', amountMinor: 15000, type: 'debit', categoryId: 'shopping', description: 'MOM GLASSES', isPersonal: false },
      { txnDate: '2026-03-19', amountMinor: 50000, type: 'credit', categoryId: 'income', description: 'FAMILY REFUND', isPersonal: false },
      { txnDate: '2026-03-20', amountMinor: 25000, type: 'debit', categoryId: 'transfers', description: 'OWN TRANSFER', isPersonal: true },
    ];
    const filtered = excludeFamilyAndTransfers(mixed, new Set(['transfers']));
    expect(filtered).toEqual(fixture);
    expect(sumSpend(filtered)).toBe(sumSpend(fixture));
    expect(sumIncome(filtered)).toBe(sumIncome(fixture));
    expect(spendByCategory(filtered).has('shopping')).toBe(false);
    expect(spendByCategory(filtered).has('transfers')).toBe(false);
  });
});
