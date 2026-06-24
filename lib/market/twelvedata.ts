/**
 * Twelve Data provider (REST, requires env.MARKET_DATA_API_KEY).
 * Endpoint: GET https://api.twelvedata.com/price?symbol=AAPL&apikey=KEY → { price: "189.20" }
 * We fetch /quote to also get currency + timestamp when available, falling back to /price.
 * Per-ticker failures are skipped.
 */
import { env } from '@/lib/env';
import { toMinor } from '@/lib/money';
import type { MarketDataProvider, Quote } from './types';

interface TwelveDataQuote {
  symbol?: string;
  close?: string;
  price?: string;
  currency?: string;
  timestamp?: number;
  datetime?: string;
  status?: string;
  code?: number;
}

export class TwelveDataProvider implements MarketDataProvider {
  readonly name = 'twelvedata';
  private readonly apiKey: string;

  constructor(apiKey = env.MARKET_DATA_API_KEY) {
    if (!apiKey) {
      throw new Error('MARKET_DATA_API_KEY is required for the Twelve Data provider');
    }
    this.apiKey = apiKey;
  }

  async getQuotes(tickers: string[]): Promise<Quote[]> {
    const results: Quote[] = [];
    for (const ticker of tickers) {
      try {
        const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(
          ticker,
        )}&apikey=${this.apiKey}`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = (await res.json()) as TwelveDataQuote;
        // Twelve Data returns { code, status: "error" } on failure (HTTP 200).
        if (data.status === 'error' || data.code) continue;

        const priceStr = data.close ?? data.price;
        if (!priceStr) continue;
        const price = Number(priceStr);
        if (Number.isNaN(price) || price <= 0) continue;

        const asOf = data.timestamp
          ? new Date(data.timestamp * 1000).toISOString()
          : data.datetime
            ? new Date(data.datetime).toISOString()
            : new Date().toISOString();

        results.push({
          ticker: ticker.toUpperCase(),
          priceMinor: toMinor(price),
          currency: (data.currency ?? 'USD').toUpperCase(),
          asOf,
        });
      } catch {
        continue;
      }
    }
    return results;
  }
}
