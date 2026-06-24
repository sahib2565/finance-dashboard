/**
 * Finnhub provider (REST, requires env.MARKET_DATA_API_KEY).
 * Endpoint: GET https://finnhub.io/api/v1/quote?symbol=AAPL&token=KEY
 *   → { c: current, pc: prevClose, t: unix-seconds, ... }
 * Finnhub doesn't return a currency on /quote, so we assume USD (its free tier is US equities).
 * Per-ticker failures are skipped.
 */
import { env } from '@/lib/env';
import { toMinor } from '@/lib/money';
import type { MarketDataProvider, Quote } from './types';

interface FinnhubQuote {
  c?: number; // current price
  pc?: number; // previous close
  t?: number; // unix seconds
}

export class FinnhubProvider implements MarketDataProvider {
  readonly name = 'finnhub';
  private readonly apiKey: string;

  constructor(apiKey = env.MARKET_DATA_API_KEY) {
    if (!apiKey) {
      throw new Error('MARKET_DATA_API_KEY is required for the Finnhub provider');
    }
    this.apiKey = apiKey;
  }

  async getQuotes(tickers: string[]): Promise<Quote[]> {
    const results: Quote[] = [];
    for (const ticker of tickers) {
      try {
        const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(
          ticker,
        )}&token=${this.apiKey}`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = (await res.json()) as FinnhubQuote;
        const price = data.c && data.c > 0 ? data.c : data.pc;
        if (price == null || price <= 0 || Number.isNaN(price)) continue;

        const asOf = data.t ? new Date(data.t * 1000).toISOString() : new Date().toISOString();
        results.push({
          ticker: ticker.toUpperCase(),
          priceMinor: toMinor(price),
          currency: 'USD',
          asOf,
        });
      } catch {
        continue;
      }
    }
    return results;
  }
}
