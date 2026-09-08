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
      priceCurrency: 'USD',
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
      priceCurrency: 'USD',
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
      priceCurrency: 'USD',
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


describe('portfolio: currency conversion', () => {
  const holding: ValuationInput = {
    id: 'usd', ticker: 'NVDA', exchange: 'US', name: null, account: null,
    quantity: 10, costBasisMinor: 150000, currency: 'EUR',
    priceMinor: 20000, priceCurrency: 'USD', priceAsOf: '2026-09-08T12:00:00Z',
  };
  it('converts USD quotes before combining them with EUR holdings and cost bases', () => {
    const s = computePortfolio([holding, { ...holding, id: 'eur', ticker: 'QDVE',
      currency: 'EUR', priceCurrency: 'EUR', quantity: 5, priceMinor: 10000, costBasisMinor: 40000 }],
      { currency: 'EUR', rates: { USD: 1.1 } });
    expect(s.holdings[0].marketValueMinor).toBe(181818);
    expect(s.holdings[0].gainMinor).toBe(31818);
    expect(s.holdings[0].costBasisMinor).toBe(150000);
    expect(s.holdings[0].priceMinor).toBe(20000);
    expect(s.holdings[0].priceCurrency).toBe('USD');
    expect(s.totalValueMinor).toBe(231818);
    expect(s.totalCostMinor).toBe(190000);
    expect(s.totalGainMinor).toBe(41818);
    expect(s.allocation.reduce((sum, a) => sum + a.pct, 0)).toBeCloseTo(1);
  });
  it('converts non-base costs for reporting without overwriting original edit values', () => {
    const s = computePortfolio([{ ...holding, currency: 'USD', costBasisMinor: 100000 }],
      { currency: 'EUR', rates: { USD: 1.25 } });
    expect(s.holdings[0].costBasisMinor).toBe(100000);
    expect(s.holdings[0].currency).toBe('USD');
    expect(s.holdings[0].baseCostBasisMinor).toBe(80000);
    expect(s.totalValueMinor).toBe(160000);
    expect(s.totalGainMinor).toBe(80000);
  });
  it('converts the whole position before rounding to avoid fractional-share drift', () => {
    const s = computePortfolio([{ ...holding, quantity: 100.5, priceMinor: 1 }],
      { currency: 'EUR', rates: { USD: 3 } });
    expect(s.totalValueMinor).toBe(34);
  });
  it('does not assume a 1:1 rate when FX is missing', () => {
    expect(() => computePortfolio([holding], { currency: 'EUR' })).toThrow('Exchange rate unavailable');
  });
  it('converts in the opposite direction when the dashboard base changes to USD', () => {
    const s = computePortfolio([{ ...holding, priceCurrency: 'EUR' }], { currency: 'USD', rates: { EUR: 0.8 } });
    expect(s.totalValueMinor).toBe(250000);
    expect(s.totalCostMinor).toBe(187500);
  });
});
