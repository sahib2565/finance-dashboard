/**
 * Manual holdings mutations: add / edit / delete a position from the Portfolio page.
 *
 * Semantics match the CSV importer:
 *  - A position's identity is (ticker, exchange, account) — adding a position that
 *    already exists MERGES into it (same upsert-on-dedupe-key as imports).
 *  - Cost basis = quantity × medium price (avg price per share), integer minor units.
 *  - New securities are auto-created and get a best-effort immediate price fetch so
 *    the position is valued without waiting for the next worker cycle.
 *  - Deleting the last holding of a security removes the security too (keeps the
 *    price worker from polling symbols nobody holds).
 */
import Decimal from 'decimal.js';
import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/lib/db';
import { holdings, priceSnapshots, securities } from '@/lib/db/schema';
import { getProvider } from '@/lib/market';
import { normalizeExchange, resolveSymbol } from '@/lib/market/exchanges';
import type { HoldingInput } from '@/lib/types';

import { ensureSecurity, holdingDedupeKey } from './ingestion';

export async function upsertHolding(input: HoldingInput): Promise<{ id: string }> {
  const ticker = input.ticker.replace(/\s+/g, '').toUpperCase();
  if (!ticker) throw new Error('Ticker is required');

  const exchange = normalizeExchange(input.exchange);
  const account = input.account?.trim() || null;
  const currency = (input.currency ?? 'EUR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Invalid purchase-cost currency');

  const quantityDec = new Decimal(input.quantity || 0);
  if (!quantityDec.isFinite() || quantityDec.lte(0)) {
    throw new Error('Quantity must be greater than zero');
  }
  const unitCostMinor = Math.abs(Math.round(input.unitCostMinor));
  if (!Number.isFinite(unitCostMinor) || unitCostMinor <= 0) {
    throw new Error('Medium price must be greater than zero');
  }

  const quantity = quantityDec.toString();
  const costBasisMinor = new Decimal(unitCostMinor).times(quantityDec).round().toNumber();
  const securityId = await ensureSecurity(ticker, exchange, currency);
  const dedupeKey = holdingDedupeKey(ticker, exchange, account);

  const values = {
    securityId,
    quantity,
    costBasisMinor,
    currency,
    account,
    dedupeKey,
    sourceFile: 'manual',
    importedAt: new Date(),
  };

  let id: string;
  if (input.id) {
    try {
      const updated = await db
        .update(holdings)
        .set(values)
        .where(eq(holdings.id, input.id))
        .returning({ id: holdings.id });
      if (!updated[0]) throw new Error('That position no longer exists');
      id = updated[0].id;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new Error('You already have a position for that ticker/exchange/account');
      }
      throw err;
    }
  } else {
    // Same merge-on-conflict semantics as the CSV importer.
    const inserted = await db
      .insert(holdings)
      .values(values)
      .onConflictDoUpdate({ target: holdings.dedupeKey, set: values })
      .returning({ id: holdings.id });
    id = inserted[0]!.id;
  }

  await bestEffortPriceFetch(securityId, ticker, exchange);
  return { id };
}

export async function deleteHolding(id: string): Promise<void> {
  const deleted = await db
    .delete(holdings)
    .where(eq(holdings.id, id))
    .returning({ securityId: holdings.securityId });
  const securityId = deleted[0]?.securityId;
  if (!securityId) return;

  // If nothing else holds this security, drop it (snapshots cascade with it).
  const remaining = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(holdings)
    .where(eq(holdings.securityId, securityId));
  if ((remaining[0]?.n ?? 0) === 0) {
    await db.delete(securities).where(eq(securities.id, securityId));
  }
}

/** Fetch a quote for one symbol and snapshot it, if it doesn't already have a price. */
async function bestEffortPriceFetch(
  securityId: string,
  ticker: string,
  exchange: string,
): Promise<void> {
  try {
    const existing = await db
      .select({ id: priceSnapshots.id })
      .from(priceSnapshots)
      .where(and(eq(priceSnapshots.securityId, securityId)))
      .limit(1);
    if (existing.length > 0) return;

    const provider = getProvider();
    const [quote] = await provider.getQuotes([resolveSymbol(ticker, exchange)]);
    if (!quote) return;

    await db.insert(priceSnapshots).values({
      securityId,
      priceMinor: quote.priceMinor,
      currency: quote.currency,
      capturedAt: quote.asOf ? new Date(quote.asOf) : new Date(),
      source: provider.name,
    });
  } catch {
    /* valuation will show "—" until the next refresh */
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}
