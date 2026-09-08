/**
 * Yahoo Finance provider (yahoo-finance2, no API key required).
 * Quotes each ticker individually so one bad/unknown symbol skips itself instead of
 * failing the batch.
 */
import YahooFinance from 'yahoo-finance2';

import { normalizeQuote } from '@/lib/currency';
import type { MarketDataProvider, Quote } from './types';

// Suppress the library's survey/notice logging noise.
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

export class YahooProvider implements MarketDataProvider {
  readonly name = 'yahoo';

  async getQuotes(tickers: string[]): Promise<Quote[]> {
    const results: Quote[] = [];
    for (const ticker of tickers) {
      try {
        const q = await yahooFinance.quote(ticker);
        const price =
          q?.regularMarketPrice ??
          q?.postMarketPrice ??
          q?.preMarketPrice ??
          q?.regularMarketPreviousClose;
        if (price == null || Number.isNaN(price)) continue;

        if (!q?.currency) continue;
        const normalized = normalizeQuote(price, q.currency);
        const asOf = toIso(q?.regularMarketTime);

        results.push({
          ticker: ticker.toUpperCase(),
          ...normalized,
          asOf,
        });
      } catch {
        // Skip this ticker; continue the batch.
        continue;
      }
    }
    return results;
  }
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') {
    // yahoo-finance2 returns seconds for some fields; normalize if it looks like seconds.
    const ms = value < 1e12 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}
