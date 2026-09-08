import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertMinor, normalizeQuote } from '@/lib/currency';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.resetModules(); });

it('normalizes pence while distinguishing GBp from GBP', () => {
  expect(normalizeQuote(1250, 'GBp')).toEqual({ priceMinor: 1250, currency: 'GBP' });
  expect(normalizeQuote(1250, 'GBX')).toEqual({ priceMinor: 1250, currency: 'GBP' });
  expect(normalizeQuote(12.50, 'GBP')).toEqual({ priceMinor: 1250, currency: 'GBP' });
  expect(convertMinor(125000, 'GBX', 'EUR', { GBP: 0.8 })).toBe(1563);
});

it('rejects unknown currencies and invalid prices instead of inventing USD', () => {
  expect(() => normalizeQuote(100, '')).toThrow();
  expect(() => normalizeQuote(Infinity, 'EUR')).toThrow();
  expect(() => convertMinor(100, 'USD', 'EUR', { USD: 0 })).toThrow();
});

describe('FX provider', () => {
  async function setup(payload: unknown) {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-09-08T12:00:00Z'));
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    const { getFxRates } = await import('@/lib/market/fx');
    return { getFxRates, fetchMock };
  }
  it('uses full precision rates and caches identical requests', async () => {
    const { getFxRates, fetchMock } = await setup({ base: 'EUR', date: '2026-09-07', rates: { USD: 1.173456 } });
    const a = await getFxRates('EUR', ['EUR', 'USD', 'USD']);
    expect(a.rates.USD).toBe(1.173456);
    expect(a.asOf).toBe('2026-09-07');
    await getFxRates('EUR', ['USD']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('symbols=USD');
  });
  it('needs no network for same-currency portfolios', async () => {
    const { getFxRates, fetchMock } = await setup({});
    expect(await getFxRates('EUR', ['EUR'])).toEqual({ rates: { EUR: 1 }, asOf: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    { base: 'USD', date: '2026-09-07', rates: { USD: 1.1 } },
    { base: 'EUR', date: '2026-09-07', rates: {} },
    { base: 'EUR', date: '2026-08-01', rates: { USD: 1.1 } },
    { base: 'EUR', date: '2026-09-09', rates: { USD: 1.1 } },
    { base: 'EUR', date: '2026-09-07', rates: { USD: -1 } },
  ])('rejects incorrect, missing, stale or future rates: %j', async payload => {
    const { getFxRates } = await setup(payload);
    await expect(getFxRates('EUR', ['USD'])).rejects.toThrow();
  });
  it('accepts the last working day across a weekend', async () => {
    const { getFxRates } = await setup({ base: 'EUR', date: '2026-09-04', rates: { USD: 1.1 } });
    expect((await getFxRates('EUR', ['USD'])).asOf).toBe('2026-09-04');
  });
  it('surfaces provider outages instead of substituting parity', async () => {
    const { getFxRates, fetchMock } = await setup({});
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(getFxRates('EUR', ['USD'])).rejects.toThrow('offline');
  });
});
