/**
 * CSV ingestion engine (TASK_BOARD T3.1/T3.2 · DATA_MODEL §4–6).
 *
 * Pipeline: map raw row by ColumnMapping → Zod validate → normalize
 * (date→ISO, money→minor units, type from column-or-sign, ticker uppercase) →
 * compute deterministic dedupe key → idempotent upsert (onConflictDoUpdate on the
 * dedupe unique index).
 *
 * Design notes:
 *  - The pure mapping / normalization / dedupe-key logic is exported so it can be
 *    unit-tested without a database.
 *  - Money is INTEGER MINOR UNITS. `amount` is normalized to a POSITIVE magnitude;
 *    direction lives in `type` (DATA_MODEL §3 sign convention).
 *  - One bad row never throws — it's collected into ImportResult.errors and we continue.
 *  - Transactions never overwrite a locked category (category_locked = true).
 *  - After inserting transactions we categorize the unlocked ones.
 */
import { createHash } from 'node:crypto';

import { and, eq, sql } from 'drizzle-orm';
import Decimal from 'decimal.js';
import { isValid, parse as parseDate } from 'date-fns';

import { db } from '@/lib/db';
import { holdings, securities, transactions } from '@/lib/db/schema';
import { toMinor } from '@/lib/money';
import {
  stockCsvRowSchema,
  transactionCsvRowSchema,
  type StockCsvRow,
  type TransactionCsvRow,
} from '@/lib/schema/csv';
import type { ColumnMapping, ImportError, ImportResult, TxnType } from '@/lib/types';

import { applyRulesToTransactions } from './categorize';
import { getSettings } from './settings';
import { normalizeExchange } from '@/lib/market/exchanges';

// ---------------------------------------------------------------------------
// Pure helpers (DB-free, unit-testable)
// ---------------------------------------------------------------------------

/** Map a raw CSV row (keyed by header) to canonical keys via the mapping. */
export function mapRow(
  raw: Record<string, string>,
  mapping: ColumnMapping,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [canonicalKey, header] of Object.entries(mapping)) {
    if (!header) continue;
    const value = raw[header];
    if (value != null) {
      const trimmed = String(value).trim();
      if (trimmed !== '') out[canonicalKey] = trimmed;
    }
  }
  return out;
}

const DATE_FORMATS = [
  'yyyy-MM-dd',
  'yyyy/MM/dd',
  'MM/dd/yyyy',
  'M/d/yyyy',
  'dd/MM/yyyy',
  'd/M/yyyy',
  'MM-dd-yyyy',
  'dd-MM-yyyy',
  'MM/dd/yy',
  'M/d/yy',
  'dd.MM.yyyy',
  'd.M.yyyy',
  'yyyyMMdd',
  'MMM d, yyyy',
  'MMM dd, yyyy',
  'd MMM yyyy',
  'dd MMM yyyy',
];

/**
 * Normalize a date string to ISO `yyyy-MM-dd`. Accepts common formats.
 * Returns null when the value can't be parsed (caller reports the row).
 */
export function normalizeDate(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  // Fast path: already ISO (optionally with a time component).
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const probe = parseDate(`${y}-${m}-${d}`, 'yyyy-MM-dd', new Date());
    if (isValid(probe)) return `${y}-${m}-${d}`;
  }

  const ref = new Date(2000, 0, 1);
  for (const fmt of DATE_FORMATS) {
    const parsed = parseDate(value, fmt, ref);
    if (isValid(parsed)) {
      return toIsoDate(parsed);
    }
  }

  // Last resort: native Date parsing for anything ISO-ish with timezone.
  const native = new Date(value);
  if (isValid(native)) return toIsoDate(native);

  return null;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parse a money string/number → { minor (positive magnitude), negative }.
 * Strips currency symbols, thousands separators, and accounting parens (e.g. "(12.50)").
 * Returns null when not numeric.
 */
export function parseAmount(
  input: string | number,
  fractionDigits = 2,
): { minor: number; negative: boolean } | null {
  let s = String(input).trim();
  if (!s) return null;

  let negative = false;
  // Accounting negatives: (12.50)
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Strip currency symbols / spaces / thousands separators, keep digits, sign, dot.
  s = s.replace(/[^0-9.\-]/g, '');
  if (s.startsWith('-')) {
    negative = true;
    s = s.replace(/-/g, '');
  } else {
    s = s.replace(/-/g, '');
  }
  if (s === '' || s === '.') return null;
  if (Number.isNaN(Number(s))) return null;

  const minor = toMinor(s, fractionDigits);
  return { minor: Math.abs(minor), negative: minor < 0 ? true : negative };
}

/**
 * Derive the transaction type. An explicit `type` column wins; otherwise the sign of
 * the amount decides (negative = debit/spend, positive = credit/income).
 */
export function deriveType(explicit: string | undefined, amountNegative: boolean): TxnType {
  if (explicit) {
    const t = explicit.toLowerCase().trim();
    if (t === 'debit' || t === 'dr' || t === 'd' || t === 'withdrawal' || t === 'spend') {
      return 'debit';
    }
    if (
      t === 'credit' ||
      t === 'cr' ||
      t === 'c' ||
      t === 'deposit' ||
      t === 'income' ||
      t === 'refund'
    ) {
      return 'credit';
    }
  }
  return amountNegative ? 'debit' : 'credit';
}

/** Normalize a free-text description (collapse whitespace). */
export function normalizeDescription(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

/** A normalized, ready-to-persist transaction (before DB defaults). */
export interface NormalizedTransaction {
  txnDate: string;
  description: string;
  rawDescription: string;
  amountMinor: number;
  currency: string;
  type: TxnType;
  account: string | null;
  category: string | null;
  dedupeKey: string;
}

/**
 * Transaction dedupe key (DATA_MODEL §6):
 *   sha256(txn_date, normalized_raw_description, amount_minor, account)
 */
export function transactionDedupeKey(fields: {
  txnDate: string;
  rawDescription: string;
  amountMinor: number;
  account: string | null;
}): string {
  const normDesc = normalizeDescription(fields.rawDescription).toUpperCase();
  const account = (fields.account ?? '').trim().toUpperCase();
  return sha256([fields.txnDate, normDesc, String(fields.amountMinor), account].join('|'));
}

/** Normalize one mapped+validated transaction row. Pure. */
export function normalizeTransactionRow(
  row: TransactionCsvRow,
  defaultCurrency = 'USD',
): NormalizedTransaction {
  const txnDate = normalizeDate(String(row.date));
  if (!txnDate) throw new IngestionError(`Invalid date: "${row.date}"`);

  const parsedAmount = parseAmount(row.amount);
  if (!parsedAmount) throw new IngestionError(`Invalid amount: "${row.amount}"`);

  const rawDescription = normalizeDescription(String(row.description));
  const type = deriveType(row.type, parsedAmount.negative);
  const currency = (row.currency ?? defaultCurrency).toUpperCase();
  const account = row.account ? row.account.trim() : null;

  return {
    txnDate,
    description: rawDescription,
    rawDescription,
    amountMinor: parsedAmount.minor,
    currency,
    type,
    account,
    category: row.category ? row.category.trim() : null,
    dedupeKey: transactionDedupeKey({
      txnDate,
      rawDescription,
      amountMinor: parsedAmount.minor,
      account,
    }),
  };
}

/** A normalized, ready-to-persist holding. */
export interface NormalizedHolding {
  ticker: string;
  exchange: string;
  quantity: string;
  costBasisMinor: number;
  currency: string;
  purchaseDate: string | null;
  account: string | null;
  dedupeKey: string;
}

/**
 * Holdings dedupe key — per-position (DATA_MODEL §6):
 *   sha256(ticker, exchange, account)
 */
export function holdingDedupeKey(
  ticker: string,
  exchange: string,
  account: string | null,
): string {
  return sha256(
    [ticker.toUpperCase(), exchange.toUpperCase(), (account ?? '').trim().toUpperCase()].join('|'),
  );
}

/** Normalize one mapped+validated stock row. Pure. */
export function normalizeStockRow(
  row: StockCsvRow,
  defaultCurrency = 'EUR',
): NormalizedHolding {
  const ticker = String(row.ticker).trim().toUpperCase();
  if (!ticker) throw new IngestionError('Missing ticker');

  const qtyStr = String(row.quantity).trim().replace(/[^0-9.\-]/g, '');
  if (qtyStr === '' || Number.isNaN(Number(qtyStr))) {
    throw new IngestionError(`Invalid quantity: "${row.quantity}"`);
  }
  const quantityDec = new Decimal(qtyStr);
  const quantity = quantityDec.toString();

  // Cost basis: prefer a per-share "medium price" (total = price × quantity);
  // fall back to a precomputed total cost basis.
  let costBasisMinor: number;
  if (row.unit_cost != null && String(row.unit_cost).trim() !== '') {
    const unit = parseAmount(row.unit_cost);
    if (!unit) throw new IngestionError(`Invalid medium price: "${row.unit_cost}"`);
    costBasisMinor = new Decimal(unit.minor).times(quantityDec).round().toNumber();
  } else if (row.cost_basis != null && String(row.cost_basis).trim() !== '') {
    const cost = parseAmount(row.cost_basis);
    if (!cost) throw new IngestionError(`Invalid cost basis: "${row.cost_basis}"`);
    costBasisMinor = cost.minor;
  } else {
    throw new IngestionError('Provide a medium price (avg price/share) or a total cost basis');
  }

  const purchaseDate = row.purchase_date ? normalizeDate(String(row.purchase_date)) : null;
  const account = row.account ? row.account.trim() : null;
  const currency = (row.currency ?? defaultCurrency).toUpperCase();
  const exchange = normalizeExchange(row.exchange);

  return {
    ticker,
    exchange,
    quantity,
    // Cost basis is a magnitude; ignore an accidental sign.
    costBasisMinor: Math.abs(costBasisMinor),
    currency,
    purchaseDate,
    account,
    dedupeKey: holdingDedupeKey(ticker, exchange, account),
  };
}

class IngestionError extends Error {}

function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

// ---------------------------------------------------------------------------
// DB-backed import flows
// ---------------------------------------------------------------------------

/**
 * Import transactions: validate + normalize each row, upsert idempotently on the
 * dedupe key (never clobbering a locked category), then categorize the unlocked rows.
 * Row 1 = header in the user's file, so we report `index + 2` as the human row number.
 */
export async function importTransactions(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  fileName: string,
  isPersonal = true,
): Promise<ImportResult> {
  const errors: ImportError[] = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;

  // Track dedupe keys seen within THIS file so intra-file duplicates are counted as skips
  // rather than racing the same upsert twice.
  const seenKeys = new Set<string>();
  const insertedIds: string[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = i + 2;
    try {
      const mapped = mapRow(rawRows[i]!, mapping);
      const parsed = transactionCsvRowSchema.safeParse(mapped);
      if (!parsed.success) {
        errors.push({ row: rowNum, message: firstZodMessage(parsed.error) });
        skipped++;
        continue;
      }

      const norm = normalizeTransactionRow(parsed.data);

      if (seenKeys.has(norm.dedupeKey)) {
        // Duplicate within the same upload.
        skipped++;
        continue;
      }
      seenKeys.add(norm.dedupeKey);

      const result = await db
        .insert(transactions)
        .values({
          txnDate: norm.txnDate,
          description: norm.description,
          rawDescription: norm.rawDescription,
          amountMinor: norm.amountMinor,
          currency: norm.currency,
          type: norm.type,
          account: norm.account,
          isPersonal,
          dedupeKey: norm.dedupeKey,
          sourceFile: fileName,
        })
        .onConflictDoUpdate({
          target: transactions.dedupeKey,
          set: {
            // Refresh the descriptive/source fields on re-import. NEVER touch
            // categoryId/categoryLocked/debtId here — manual overrides must survive.
            // Linked payment amounts/currencies/types also survive a repeated import.
            description: norm.description,
            rawDescription: norm.rawDescription,
            amountMinor: sql`case when ${transactions.debtId} is null then ${norm.amountMinor} else ${transactions.amountMinor} end`,
            currency: sql`case when ${transactions.debtId} is null then ${norm.currency} else ${transactions.currency} end`,
            type: sql`case when ${transactions.debtId} is null then ${norm.type} else ${transactions.type} end`,
            account: norm.account,
            isPersonal,
            sourceFile: fileName,
            importedAt: new Date(),
          },
        })
        // xmax = 0 for a tuple created by THIS command (insert); non-zero when the
        // ON CONFLICT path updated an existing row. Detect insert-vs-update in one trip.
        .returning({ id: transactions.id, inserted: sql<boolean>`(xmax = 0)` });

      const row = result[0]!;
      insertedIds.push(row.id);
      if (row.inserted) added++;
      else updated++;
    } catch (err) {
      errors.push({ row: rowNum, message: errorMessage(err) });
      skipped++;
    }
  }

  // Categorize the rows we just touched that aren't locked.
  if (insertedIds.length > 0) {
    try {
      await applyRulesToTransactions(insertedIds);
    } catch {
      // Categorization is best-effort; never fail the import because of it.
    }
  }

  return { added, updated, skipped, errors };
}

/**
 * Import holdings from stocks.csv. Auto-creates `securities` rows for new tickers
 * (insert ... on conflict do nothing, then read the id), then upserts the per-position
 * holding on its dedupe key.
 */
export async function importStocks(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  fileName: string,
): Promise<ImportResult> {
  const errors: ImportError[] = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;

  const seenKeys = new Set<string>();
  const { baseCurrency } = await getSettings();
  // Cache security ids by ticker+exchange within this import.
  const securityIdByKey = new Map<string, string>();

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = i + 2;
    try {
      const mapped = mapRow(rawRows[i]!, mapping);
      const parsed = stockCsvRowSchema.safeParse(mapped);
      if (!parsed.success) {
        errors.push({ row: rowNum, message: firstZodMessage(parsed.error) });
        skipped++;
        continue;
      }

      const norm = normalizeStockRow(parsed.data, baseCurrency);

      if (seenKeys.has(norm.dedupeKey)) {
        skipped++;
        continue;
      }
      seenKeys.add(norm.dedupeKey);

      // Resolve (or create) the security id for this ticker+exchange.
      const secKey = `${norm.ticker}|${norm.exchange}`;
      let securityId = securityIdByKey.get(secKey);
      if (!securityId) {
        securityId = await ensureSecurity(norm.ticker, norm.exchange, norm.currency);
        securityIdByKey.set(secKey, securityId);
      }

      const result = await db
        .insert(holdings)
        .values({
          securityId,
          quantity: norm.quantity,
          costBasisMinor: norm.costBasisMinor,
          currency: norm.currency,
          purchaseDate: norm.purchaseDate,
          account: norm.account,
          dedupeKey: norm.dedupeKey,
          sourceFile: fileName,
        })
        .onConflictDoUpdate({
          target: holdings.dedupeKey,
          set: {
            securityId,
            quantity: norm.quantity,
            costBasisMinor: norm.costBasisMinor,
            currency: norm.currency,
            purchaseDate: norm.purchaseDate,
            account: norm.account,
            sourceFile: fileName,
            importedAt: new Date(),
          },
        })
        .returning({ id: holdings.id, inserted: sql<boolean>`(xmax = 0)` });

      if (result[0]!.inserted) added++;
      else updated++;
    } catch (err) {
      errors.push({ row: rowNum, message: errorMessage(err) });
      skipped++;
    }
  }

  return { added, updated, skipped, errors };
}

/** Insert a security if (ticker, exchange) is new (do nothing on conflict), then return its id. */
export async function ensureSecurity(
  ticker: string,
  exchange: string,
  currency: string,
): Promise<string> {
  await db
    .insert(securities)
    .values({ ticker, exchange, currency })
    .onConflictDoNothing({ target: [securities.ticker, securities.exchange] });

  const found = await db
    .select({ id: securities.id })
    .from(securities)
    .where(and(eq(securities.ticker, ticker), eq(securities.exchange, exchange)))
    .limit(1);
  return found[0]!.id;
}

// ---------------------------------------------------------------------------
// Error formatting
// ---------------------------------------------------------------------------

function firstZodMessage(error: {
  issues: Array<{ path: PropertyKey[]; message: string }>;
}): string {
  const issue = error.issues[0];
  if (!issue) return 'Invalid row';
  const field = issue.path.length ? `${String(issue.path[0])}: ` : '';
  return `${field}${issue.message}`;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
