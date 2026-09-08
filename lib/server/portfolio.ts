/**
 * Portfolio valuation service (TASK_BOARD T3.5).
 *
 * Reads holdings × latest price per security (price_snapshots, max captured_at) and
 * computes market value, gain/loss (abs + %), totals, and allocation by holding.
 *
 * Money is INTEGER MINOR UNITS. marketValue = round(quantity × priceMinor).
 * A price is "stale" if it's missing or older than 2× the configured refresh interval.
 *
 * The math is a pure exported function (computePortfolio) for tests; the DB read path
 * wraps it.
 */
import Decimal from 'decimal.js';
import { convertMinor } from '@/lib/currency';
import { getFxRates } from '@/lib/market/fx';
import { desc, eq, inArray } from 'drizzle-orm';

import { db } from '@/lib/db';
import { holdings, priceSnapshots, securities, settings } from '@/lib/db/schema';
import type { AllocationSlice, HoldingView, PortfolioSummary } from '@/lib/types';

export interface ValuationInput {
  id: string;
  ticker: string;
  exchange: string;
  name: string | null;
  account: string | null;
  quantity: number;
  costBasisMinor: number;
  currency: string;
  /** Latest price in minor units, or null if no snapshot exists. */
  priceMinor: number | null;
  priceCurrency: string;
  /** ISO timestamp of the latest price, or null. */
  priceAsOf: string | null;
}

/** Market value of a position: round(quantity × priceMinor). Pure. */
export function marketValueMinor(quantity: number, priceMinor: number): number {
  return new Decimal(quantity).times(priceMinor).round().toNumber();
}

/**
 * Compute a full PortfolioSummary from per-holding valuation inputs.
 * Pure + deterministic; `now` and `staleAfterMs` are injected for testability.
 */
export function computePortfolio(
  inputs: ValuationInput[],
  opts: { currency?: string; now?: Date; staleAfterMs?: number; rates?: Record<string, number>; fxAsOf?: string | null } = {},
): PortfolioSummary {
  const baseCurrency = opts.currency ?? 'USD';
  const now = opts.now ?? new Date();
  const staleAfterMs = opts.staleAfterMs ?? 30 * 60 * 1000; // default 2×15m

  const holdingsView: HoldingView[] = [];
  let totalValueMinor = 0;
  let totalCostMinor = 0;
  let latestAsOf: number | null = null;

  for (const h of inputs) {
    const hasPrice = h.priceMinor != null;
    const rates = opts.rates ?? {};
    const baseCost = convertMinor(h.costBasisMinor, h.currency, baseCurrency, rates);
    // Convert the entire position before rounding, rather than rounding the unit price first.
    const mv = hasPrice ? convertMinor(new Decimal(h.quantity).times(h.priceMinor!), h.priceCurrency, baseCurrency, rates) : 0;
    const gainMinor = hasPrice ? mv - baseCost : 0;
    const gainPct = hasPrice && baseCost !== 0 ? gainMinor / baseCost : 0;

    let stale = true;
    if (hasPrice && h.priceAsOf) {
      const asOfMs = new Date(h.priceAsOf).getTime();
      stale = now.getTime() - asOfMs > staleAfterMs;
      latestAsOf = latestAsOf === null ? asOfMs : Math.max(latestAsOf, asOfMs);
    }

    holdingsView.push({
      id: h.id,
      ticker: h.ticker,
      exchange: h.exchange,
      name: h.name,
      account: h.account,
      quantity: h.quantity,
      costBasisMinor: h.costBasisMinor,
      baseCostBasisMinor: baseCost,
      priceCurrency: h.priceCurrency,
      priceMinor: h.priceMinor,
      marketValueMinor: mv,
      gainMinor,
      gainPct,
      currency: h.currency || baseCurrency,
      priceAsOf: h.priceAsOf,
      stale,
    });

    totalValueMinor += mv;
    totalCostMinor += baseCost;
  }

  const totalGainMinor = totalValueMinor - totalCostMinor;
  const totalGainPct = totalCostMinor !== 0 ? totalGainMinor / totalCostMinor : 0;

  // Allocation by holding (share of total market value).
  const allocation: AllocationSlice[] = holdingsView
    .filter((h) => h.marketValueMinor > 0)
    .map((h) => ({
      label: h.ticker,
      valueMinor: h.marketValueMinor,
      pct: totalValueMinor > 0 ? h.marketValueMinor / totalValueMinor : 0,
    }))
    .sort((a, b) => b.valueMinor - a.valueMinor);

  return {
    currency: baseCurrency,
    fxAsOf: opts.fxAsOf ?? null,
    asOf: latestAsOf !== null ? new Date(latestAsOf).toISOString() : null,
    totalValueMinor,
    totalCostMinor,
    totalGainMinor,
    totalGainPct,
    holdings: holdingsView,
    allocation,
  };
}

// ---------------------------------------------------------------------------
// DB read path
// ---------------------------------------------------------------------------

export async function getPortfolio(): Promise<PortfolioSummary> {
  const [baseCurrency, refreshMinutes] = await readSettings();

  const holdingRows = await db
    .select({
      id: holdings.id,
      securityId: holdings.securityId,
      quantity: holdings.quantity,
      costBasisMinor: holdings.costBasisMinor,
      currency: holdings.currency,
      account: holdings.account,
      ticker: securities.ticker,
      exchange: securities.exchange,
      name: securities.name,
    })
    .from(holdings)
    .innerJoin(securities, eq(holdings.securityId, securities.id));

  if (holdingRows.length === 0) {
    return computePortfolio([], {
      currency: baseCurrency,
      staleAfterMs: refreshMinutes * 60 * 1000 * 2,
    });
  }

  // Latest price per security: pull recent snapshots and keep the newest per security.
  const securityIds = Array.from(new Set(holdingRows.map((h) => h.securityId)));
  const latestPriceBySecurity = await loadLatestPrices(securityIds);

  const inputs: ValuationInput[] = holdingRows.map((h) => {
    const latest = latestPriceBySecurity.get(h.securityId);
    return {
      id: h.id,
      ticker: h.ticker,
      exchange: h.exchange,
      name: h.name,
      account: h.account,
      quantity: Number(h.quantity),
      costBasisMinor: h.costBasisMinor,
      currency: h.currency,
      priceMinor: latest?.priceMinor ?? null,
      priceCurrency: latest?.currency ?? h.currency,
      priceAsOf: latest?.capturedAt ? latest.capturedAt.toISOString() : null,
    };
  });

  const fx = await getFxRates(baseCurrency, inputs.flatMap(h => [h.currency, ...(h.priceMinor == null ? [] : [h.priceCurrency])]));
  return computePortfolio(inputs, {
    rates: fx.rates,
    fxAsOf: fx.asOf,
    currency: baseCurrency,
    staleAfterMs: refreshMinutes * 60 * 1000 * 2,
  });
}

interface LatestPrice {
  currency: string;
  priceMinor: number;
  capturedAt: Date;
}

async function loadLatestPrices(
  securityIds: string[],
): Promise<Map<string, LatestPrice>> {
  const map = new Map<string, LatestPrice>();
  if (securityIds.length === 0) return map;

  // Pull snapshots for these securities ordered newest-first; first seen per security wins.
  const rows = await db
    .select({
      securityId: priceSnapshots.securityId,
      priceMinor: priceSnapshots.priceMinor,
      currency: priceSnapshots.currency,
      capturedAt: priceSnapshots.capturedAt,
    })
    .from(priceSnapshots)
    .where(inArray(priceSnapshots.securityId, securityIds))
    .orderBy(desc(priceSnapshots.capturedAt));

  for (const row of rows) {
    if (!map.has(row.securityId)) {
      map.set(row.securityId, { currency: row.currency, priceMinor: row.priceMinor, capturedAt: row.capturedAt });
    }
  }
  return map;
}

async function readSettings(): Promise<[string, number]> {
  const rows = await db
    .select({ baseCurrency: settings.baseCurrency, refresh: settings.priceRefreshMinutes })
    .from(settings)
    .limit(1);
  const row = rows[0];
  return [row?.baseCurrency ?? 'EUR', row?.refresh ?? 15];
}
