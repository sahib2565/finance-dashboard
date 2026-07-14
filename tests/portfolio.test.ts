import { describe, expect, it } from 'vitest';

import { computePortfolio, marketValueMinor, type ValuationInput } from '@/lib/server/portfolio';

describe('portfolio: marketValueMinor', () => {
  it('rounds quantity * priceMinor', () => {
    // 12 shares @ $180.00 (18000 minor) = $2,160.00 = 216000 minor
    expect(marketValueMinor(12, 18000)).toBe(216000);
    // fractional shares: 2.5 @ $100.005? price is integer minor, so 2.5 * 18999 = 47497.5 → 47498
    expect(marketValueMinor(2.5, 18999)).toBe(47498);
  });
});

describe('portfolio: computePortfolio (known inputs → known outputs)', () => {
  const now = new Date('2026-06-23T12:00:00.000Z');
  // refresh 15m → stale after 30m.
  const staleAfterMs = 30 * 60 * 1000;

  const inputs: ValuationInput[] = [
    {
      id: 'h1',
      ticker: 'AAPL',
      exchange: 'US',
      name: 'Apple',
      account: 'Fidelity',
      quantity: 10,
      costBasisMinor: 150000, // $1,500.00
      currency: 'USD',
      priceMinor: 20000, // $200.00
      priceAsOf: '2026-06-23T11:50:00.000Z', // 10m old → fresh
    },
    {
      id: 'h2',
      ticker: 'VTI',
      exchange: 'US',
      name: 'Vanguard Total',
      account: null,
      quantity: 5,
      costBasisMinor: 100000, // $1,000.00
      currency: 'USD',
      priceMinor: 22000, // $220.00
      priceAsOf: '2026-06-23T10:00:00.000Z', // 2h old → stale
    },
  ];

  const summary = computePortfolio(inputs, { currency: 'USD', now, staleAfterMs });

  it('computes per-holding market value and gain', () => {
    const aapl = summary.holdings.find((h) => h.ticker === 'AAPL')!;
    expect(aapl.marketValueMinor).toBe(200000); // 10 * 20000
    expect(aapl.gainMinor).toBe(50000); // 200000 - 150000
    expect(aapl.gainPct).toBeCloseTo(50000 / 150000, 10);
    expect(aapl.stale).toBe(false);

    const vti = summary.holdings.find((h) => h.ticker === 'VTI')!;
    expect(vti.marketValueMinor).toBe(110000); // 5 * 22000
    expect(vti.gainMinor).toBe(10000);
    expect(vti.stale).toBe(true); // 2h old
  });

  it('computes totals', () => {
    expect(summary.totalValueMinor).toBe(310000); // 200000 + 110000
    expect(summary.totalCostMinor).toBe(250000); // 150000 + 100000
    expect(summary.totalGainMinor).toBe(60000);
    expect(summary.totalGainPct).toBeCloseTo(60000 / 250000, 10);
  });

  it('computes allocation that sums to 1 and is sorted by value', () => {
    const total = summary.allocation.reduce((acc, a) => acc + a.pct, 0);
    expect(total).toBeCloseTo(1, 10);
    expect(summary.allocation[0]!.label).toBe('AAPL'); // largest first
    expect(summary.allocation[0]!.valueMinor).toBe(200000);
  });

  it('asOf is the newest price timestamp', () => {
    expect(summary.asOf).toBe('2026-06-23T11:50:00.000Z');
  });
});

describe('portfolio: missing price handled gracefully', () => {
  const now = new Date('2026-06-23T12:00:00.000Z');
  it('flags stale and contributes zero value when no price exists', () => {
    const inputs: ValuationInput[] = [
      {
        id: 'h1',
        ticker: 'NOPRICE',
        exchange: '',
        name: null,
        account: null,
        quantity: 10,
        costBasisMinor: 100000,
        currency: 'USD',
        priceMinor: null,
        priceAsOf: null,
      },
    ];
    const s = computePortfolio(inputs, { now });
    expect(s.holdings[0]!.stale).toBe(true);
    expect(s.holdings[0]!.marketValueMinor).toBe(0);
    expect(s.holdings[0]!.gainMinor).toBe(0);
    expect(s.totalValueMinor).toBe(0);
    expect(s.allocation).toHaveLength(0); // zero-value holdings excluded
    expect(s.asOf).toBeNull();
  });
});

describe('portfolio: empty', () => {
  it('returns zeroed totals', () => {
    const s = computePortfolio([]);
    expect(s.totalValueMinor).toBe(0);
    expect(s.totalGainPct).toBe(0);
    expect(s.holdings).toHaveLength(0);
    expect(s.asOf).toBeNull();
  });
});
