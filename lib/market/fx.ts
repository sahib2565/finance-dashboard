/** Daily reference FX rates; no portfolio amounts or tickers leave the server.
 * API contract: https://frankfurter.dev/v1/ (latest working day's rates).
 */
import { z } from 'zod';

const responseSchema = z.object({
  base: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.record(z.string(), z.number().positive().finite()),
});
export interface FxRates { rates: Record<string, number>; asOf: string | null }
const cache = new Map<string, { fetched: number; value: FxRates }>();
const pending = new Map<string, Promise<FxRates>>();
const CACHE_MS = 60 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // permits weekends and public holidays

export async function getFxRates(base: string, currencies: string[]): Promise<FxRates> {
  const symbols = [...new Set(currencies.map(c => c === 'GBp' || c === 'GBX' ? 'GBP' : c.toUpperCase()))]
    .filter(c => c !== base).sort();
  if (!/^[A-Z]{3}$/.test(base) || symbols.some(c => !/^[A-Z]{3}$/.test(c))) throw new Error('Invalid FX currency');
  if (!symbols.length) return { rates: { [base]: 1 }, asOf: null };
  const key = `${base}:${symbols.join(',')}`;
  const saved = cache.get(key);
  if (saved && Date.now() - saved.fetched < CACHE_MS) return saved.value;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = (async (): Promise<FxRates> => {
    const url = new URL('https://api.frankfurter.dev/v1/latest');
    url.searchParams.set('base', base);
    url.searchParams.set('symbols', symbols.join(','));
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Exchange rates unavailable');
    const data = responseSchema.parse(await response.json());
    const date = new Date(`${data.date}T00:00:00Z`).getTime();
    if (data.base !== base || !Number.isFinite(date) || date > Date.now() || Date.now() - date > MAX_AGE_MS ||
        symbols.some(c => !data.rates[c])) throw new Error('Exchange rates missing or outdated');
    const value = { rates: { ...data.rates, [base]: 1 }, asOf: data.date };
    cache.set(key, { fetched: Date.now(), value });
    return value;
  })();
  pending.set(key, request);
  try { return await request; } finally { pending.delete(key); }
}
