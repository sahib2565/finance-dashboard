/**
 * CSV ingestion contracts (docs/DATA_MODEL.md §4–5).
 * Canonical fields are mapped from the user's real headers via the upload UI.
 */
import { z } from 'zod';

export const transactionCsvRowSchema = z.object({
  date: z.string().min(1),
  description: z.string().min(1),
  amount: z.union([z.string(), z.number()]),
  type: z.enum(['debit', 'credit']).optional(),
  currency: z.string().length(3).optional(),
  account: z.string().optional(),
  category: z.string().optional(),
});
export type TransactionCsvRow = z.infer<typeof transactionCsvRowSchema>;

export const stockCsvRowSchema = z
  .object({
    ticker: z.string().min(1),
    quantity: z.union([z.string(), z.number()]),
    // Exchange the ticker trades on (e.g. XETR, MILANO BORSA) — drives the price-lookup symbol.
    exchange: z.string().optional(),
    // Preferred: average price per share ("medium price"). Total cost basis = quantity × unit_cost.
    unit_cost: z.union([z.string(), z.number()]).optional(),
    // Alternative: a precomputed total cost basis for the whole position.
    cost_basis: z.union([z.string(), z.number()]).optional(),
    purchase_date: z.string().optional(),
    account: z.string().optional(),
    currency: z.string().length(3).optional(),
  })
  .refine((d) => d.unit_cost != null || d.cost_basis != null, {
    message: 'Provide a medium price (avg price/share) or a total cost basis',
    path: ['unit_cost'],
  });
export type StockCsvRow = z.infer<typeof stockCsvRowSchema>;

export interface CanonicalField {
  key: string;
  label: string;
  required: boolean;
  /** header names auto-matched during mapping (case-insensitive substring match) */
  aliases: string[];
}

export const TRANSACTION_FIELDS: CanonicalField[] = [
  { key: 'date', label: 'Date', required: true, aliases: ['date', 'transaction date', 'posted', 'time'] },
  { key: 'description', label: 'Description', required: true, aliases: ['description', 'merchant', 'name', 'memo', 'details', 'payee'] },
  { key: 'amount', label: 'Amount', required: true, aliases: ['amount', 'value', 'debit', 'credit'] },
  { key: 'type', label: 'Type (debit/credit)', required: false, aliases: ['type', 'transaction type', 'dc'] },
  { key: 'currency', label: 'Currency', required: false, aliases: ['currency', 'ccy'] },
  { key: 'account', label: 'Account', required: false, aliases: ['account', 'account name', 'card'] },
  { key: 'category', label: 'Category', required: false, aliases: ['category', 'tag'] },
];

export const STOCK_FIELDS: CanonicalField[] = [
  { key: 'ticker', label: 'Ticker', required: true, aliases: ['ticker', 'symbol', 'stock'] },
  { key: 'quantity', label: 'Quantity', required: true, aliases: ['quantity', 'qty', 'shares', 'units', 'no. of shares'] },
  { key: 'exchange', label: 'Exchange', required: false, aliases: ['exchange', 'market', 'venue', 'mic', 'borsa'] },
  {
    key: 'unit_cost',
    label: 'Avg price / share (medium price)',
    required: true,
    aliases: ['medium price', 'average price', 'avg price', 'avg cost', 'mean price', 'price per share', 'cost per share', 'unit cost', 'price'],
  },
  { key: 'cost_basis', label: 'Total cost basis (alternative)', required: false, aliases: ['cost basis', 'cost_basis', 'total cost', 'book value'] },
  { key: 'purchase_date', label: 'Purchase date', required: false, aliases: ['purchase date', 'date', 'acquired'] },
  { key: 'account', label: 'Account', required: false, aliases: ['account', 'brokerage', 'broker'] },
  { key: 'currency', label: 'Currency', required: false, aliases: ['currency', 'ccy'] },
];

/** Suggest a mapping from CSV headers to canonical fields using the alias lists. */
export function suggestMapping(headers: string[], fields: CanonicalField[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const field of fields) {
    const match = headers.find((h) => {
      const hl = h.toLowerCase().trim();
      return field.aliases.some((a) => hl === a || hl.includes(a));
    });
    if (match) mapping[field.key] = match;
  }
  return mapping;
}
