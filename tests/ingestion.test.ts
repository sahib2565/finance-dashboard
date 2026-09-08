import { describe, expect, it } from 'vitest';

import {
  deriveType,
  holdingDedupeKey,
  mapRow,
  normalizeDate,
  normalizeDescription,
  normalizeStockRow,
  normalizeTransactionRow,
  parseAmount,
  transactionDedupeKey,
} from '@/lib/server/ingestion';
import { transactionCsvRowSchema } from '@/lib/schema/csv';

describe('ingestion: mapRow', () => {
  it('maps raw headers to canonical keys and trims', () => {
    const raw = { Date: '2026-03-14', Memo: '  WHOLE FOODS  ', Amt: '-54.20', Extra: 'x' };
    const mapping = { date: 'Date', description: 'Memo', amount: 'Amt' };
    expect(mapRow(raw, mapping)).toEqual({
      date: '2026-03-14',
      description: 'WHOLE FOODS',
      amount: '-54.20',
    });
  });

  it('drops empty cells and unmapped headers', () => {
    const raw = { Date: '2026-03-14', Account: '', Note: 'hi' };
    const mapping = { date: 'Date', account: 'Account', description: 'Note' };
    const out = mapRow(raw, mapping);
    expect(out).toEqual({ date: '2026-03-14', description: 'hi' });
    expect(out.account).toBeUndefined();
  });
});

describe('ingestion: normalizeDate', () => {
  it('passes through ISO', () => {
    expect(normalizeDate('2026-03-14')).toBe('2026-03-14');
    expect(normalizeDate('2026-03-14T10:30:00Z')).toBe('2026-03-14');
  });

  it('parses common US and EU formats', () => {
    expect(normalizeDate('03/14/2026')).toBe('2026-03-14'); // MM/dd/yyyy
    expect(normalizeDate('3/14/2026')).toBe('2026-03-14');
    expect(normalizeDate('14.03.2026')).toBe('2026-03-14'); // dd.MM.yyyy
    expect(normalizeDate('Mar 14, 2026')).toBe('2026-03-14');
    expect(normalizeDate('20260314')).toBe('2026-03-14');
  });

  it('returns null for unparseable input', () => {
    expect(normalizeDate('not a date')).toBeNull();
    expect(normalizeDate('')).toBeNull();
  });
});

describe('ingestion: parseAmount', () => {
  it('parses positive and negative to positive magnitude + sign', () => {
    expect(parseAmount('54.20')).toEqual({ minor: 5420, negative: false });
    expect(parseAmount('-54.20')).toEqual({ minor: 5420, negative: true });
  });

  it('strips currency symbols and thousands separators', () => {
    expect(parseAmount('$1,234.56')).toEqual({ minor: 123456, negative: false });
    expect(parseAmount('-$1,234.56')).toEqual({ minor: 123456, negative: true });
  });

  it('handles accounting-style parentheses as negative', () => {
    expect(parseAmount('(12.50)')).toEqual({ minor: 1250, negative: true });
  });

  it('returns null for non-numeric', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('.')).toBeNull();
  });
});

describe('ingestion: deriveType', () => {
  it('uses an explicit type column when present', () => {
    expect(deriveType('debit', false)).toBe('debit');
    expect(deriveType('CREDIT', true)).toBe('credit');
    expect(deriveType('DR', false)).toBe('debit');
    expect(deriveType('cr', true)).toBe('credit');
  });

  it('falls back to amount sign (negative = debit)', () => {
    expect(deriveType(undefined, true)).toBe('debit');
    expect(deriveType(undefined, false)).toBe('credit');
    // unrecognized explicit value falls back to sign
    expect(deriveType('weird', true)).toBe('debit');
  });
});

describe('ingestion: normalizeDescription', () => {
  it('collapses whitespace', () => {
    expect(normalizeDescription('  WHOLE   FOODS  #123 ')).toBe('WHOLE FOODS #123');
  });
});

describe('ingestion: normalizeTransactionRow', () => {
  it('normalizes a signed-amount row (negative → debit)', () => {
    const parsed = transactionCsvRowSchema.parse({
      date: '03/14/2026',
      description: 'WHOLE FOODS #123',
      amount: '-54.20',
      account: 'Chase Checking',
    });
    const n = normalizeTransactionRow(parsed);
    expect(n.txnDate).toBe('2026-03-14');
    expect(n.amountMinor).toBe(5420); // positive magnitude
    expect(n.type).toBe('debit');
    expect(n.account).toBe('Chase Checking');
    expect(n.currency).toBe('USD');
  });

  it('positive amount → credit; explicit type overrides sign', () => {
    const credit = normalizeTransactionRow(
      transactionCsvRowSchema.parse({ date: '2026-03-15', description: 'PAYROLL', amount: '2200.00' }),
    );
    expect(credit.type).toBe('credit');
    expect(credit.amountMinor).toBe(220000);

    const forced = normalizeTransactionRow(
      transactionCsvRowSchema.parse({
        date: '2026-03-15',
        description: 'REFUND',
        amount: '-10.00',
        type: 'credit',
      }),
    );
    expect(forced.type).toBe('credit'); // explicit wins over the negative sign
    expect(forced.amountMinor).toBe(1000);
  });

  it('throws (caught by caller) on bad date/amount', () => {
    expect(() =>
      normalizeTransactionRow(
        transactionCsvRowSchema.parse({ date: 'nope', description: 'x', amount: '1.00' }),
      ),
    ).toThrow();
  });
});

describe('ingestion: transaction dedupe key (idempotency)', () => {
  const base = {
    txnDate: '2026-03-14',
    rawDescription: 'WHOLE FOODS #123',
    amountMinor: 5420,
    account: 'Chase Checking' as string | null,
  };

  it('same normalized fields → same key (re-import is idempotent)', () => {
    expect(transactionDedupeKey(base)).toBe(transactionDedupeKey({ ...base }));
  });

  it('is stable across the full normalize pipeline for an identical row', () => {
    const row = { date: '2026-03-14', description: 'WHOLE FOODS #123', amount: '-54.20', account: 'Chase Checking' };
    const a = normalizeTransactionRow(transactionCsvRowSchema.parse(row));
    const b = normalizeTransactionRow(transactionCsvRowSchema.parse({ ...row }));
    expect(a.dedupeKey).toBe(b.dedupeKey);
  });

  it('is insensitive to description whitespace and account/description case', () => {
    const messy = transactionDedupeKey({
      ...base,
      rawDescription: '  whole   foods   #123 ',
      account: 'chase checking',
    });
    expect(messy).toBe(transactionDedupeKey(base));
  });

  it('changes when any identifying field changes', () => {
    expect(transactionDedupeKey({ ...base, amountMinor: 5421 })).not.toBe(
      transactionDedupeKey(base),
    );
    expect(transactionDedupeKey({ ...base, txnDate: '2026-03-15' })).not.toBe(
      transactionDedupeKey(base),
    );
    expect(transactionDedupeKey({ ...base, account: 'Amex' })).not.toBe(
      transactionDedupeKey(base),
    );
  });

  it('produces a 64-char sha256 hex digest', () => {
    expect(transactionDedupeKey(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('ingestion: normalizeStockRow + holdings dedupe', () => {
  it('uppercases ticker, keeps fractional quantity, totals cost basis', () => {
    const n = normalizeStockRow(
      // schema requires ticker/quantity/cost_basis
      {
        ticker: 'aapl',
        quantity: '12.5',
        cost_basis: '1,800.00',
        account: 'Fidelity',
        purchase_date: '2024-06-01',
      },
    );
    expect(n.ticker).toBe('AAPL');
    expect(n.quantity).toBe('12.5');
    expect(n.costBasisMinor).toBe(180000);
    expect(n.purchaseDate).toBe('2024-06-01');
    expect(n.account).toBe('Fidelity');
  });

  it('per-position dedupe key = hash(ticker, exchange, account) and is idempotent', () => {
    const k1 = holdingDedupeKey('AAPL', 'US', 'Fidelity');
    const k2 = holdingDedupeKey('aapl', 'us', 'fidelity'); // case-insensitive
    expect(k1).toBe(k2);
    expect(k1).not.toBe(holdingDedupeKey('AAPL', 'US', 'Schwab'));
    expect(k1).not.toBe(holdingDedupeKey('AAPL', 'XETR', 'Fidelity')); // different exchange
    expect(k1).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects an invalid quantity', () => {
    expect(() => normalizeStockRow({ ticker: 'AAPL', quantity: 'NaN', cost_basis: '100' })).toThrow();
  });
});


it('stock cost currency defaults to EUR and respects an explicit or configured currency', () => {
  const row = { ticker: 'NVDA', quantity: '2', unit_cost: '100', exchange: 'US' };
  expect(normalizeStockRow(row).currency).toBe('EUR');
  expect(normalizeStockRow(row, 'GBP').currency).toBe('GBP');
  expect(normalizeStockRow({ ...row, currency: 'USD' }, 'EUR').currency).toBe('USD');
});
