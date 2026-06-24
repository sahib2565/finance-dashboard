/**
 * Market-data entry point (TASK_BOARD T3.4).
 *
 * Selects the provider by env.MARKET_DATA_PROVIDER, exposes getQuotes(), and provides
 * refreshPrices() which fetches quotes for every known security and writes new rows
 * into price_snapshots (the cache the valuation read-path consumes).
 */
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { priceSnapshots, securities } from '@/lib/db/schema';

import { FinnhubProvider } from './finnhub';
import { TwelveDataProvider } from './twelvedata';
import { YahooProvider } from './yahoo';
import type { MarketDataProvider, Quote } from './types';

export type { MarketDataProvider, Quote } from './types';

let cachedProvider: MarketDataProvider | null = null;

/** Construct (and memoize) the provider chosen by env. */
export function getProvider(): MarketDataProvider {
  if (cachedProvider) return cachedProvider;
  switch (env.MARKET_DATA_PROVIDER) {
    case 'finnhub':
      cachedProvider = new FinnhubProvider();
      break;
    case 'twelvedata':
      cachedProvider = new TwelveDataProvider();
      break;
    case 'yahoo':
    default:
      cachedProvider = new YahooProvider();
      break;
  }
  return cachedProvider;
}

/** Fetch quotes for the given tickers via the active provider. */
export async function getQuotes(tickers: string[]): Promise<Quote[]> {
  if (tickers.length === 0) return [];
  return getProvider().getQuotes(tickers);
}

/**
 * Refresh prices for every security: fetch quotes, insert a price_snapshots row per
 * successful quote. Returns how many were updated and the newest "as of" timestamp.
 */
export async function refreshPrices(): Promise<{ updated: number; asOf: string | null }> {
  const secs = await db
    .select({ id: securities.id, ticker: securities.ticker })
    .from(securities);
  if (secs.length === 0) return { updated: 0, asOf: null };

  const idByTicker = new Map(secs.map((s) => [s.ticker.toUpperCase(), s.id]));
  const tickers = secs.map((s) => s.ticker);

  const provider = getProvider();
  const quotes = await provider.getQuotes(tickers);
  if (quotes.length === 0) return { updated: 0, asOf: null };

  const now = new Date();
  const rows = quotes
    .map((q) => {
      const securityId = idByTicker.get(q.ticker.toUpperCase());
      if (!securityId) return null;
      return {
        securityId,
        priceMinor: q.priceMinor,
        currency: q.currency,
        capturedAt: q.asOf ? new Date(q.asOf) : now,
        source: provider.name,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length === 0) return { updated: 0, asOf: null };

  await db.insert(priceSnapshots).values(rows);

  // Newest captured_at among the rows we wrote.
  const asOf = rows
    .map((r) => r.capturedAt.getTime())
    .reduce((a, b) => Math.max(a, b), 0);

  return { updated: rows.length, asOf: new Date(asOf).toISOString() };
}
