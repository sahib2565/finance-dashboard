/**
 * Analytics aggregations (TASK_BOARD T3.8).
 *
 *  - getOverview(): KPI bundle (net worth, month spend, portfolio value, total debt) + a
 *    last-12-month net-worth series.
 *  - getSpendByCategory(range): debits grouped by category with share-of-total.
 *  - getSpendTrend(range): monthly spend + income (last 12 months by default).
 *  - getTopMerchants(range, limit): debits grouped by description.
 *
 * v1 documented proxies (no cash account is tracked yet):
 *  - netWorthMinor = portfolio.totalValueMinor − Σ(debt balances). Cash is NOT modeled.
 *  - netWorthSeries = last-12-months CUMULATIVE net cashflow (Σ income − Σ spend), a proxy
 *    for net-worth-over-time until historical balance snapshots exist.
 *
 * Pure aggregation helpers (DB-free) are exported so the math is unit-testable.
 */
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import {
  endOfMonth,
  format,
  startOfMonth,
  subMonths,
} from 'date-fns';

import { db } from '@/lib/db';
import { categories, debts, transactions } from '@/lib/db/schema';
import type {
  CategorySpend,
  DateRange,
  MerchantSpend,
  OverviewSummary,
  SpendTrendPoint,
} from '@/lib/types';

import { getPortfolio } from './portfolio';

// ---------------------------------------------------------------------------
// Pure aggregation helpers (DB-free, testable)
// ---------------------------------------------------------------------------

export interface TxnFact {
  txnDate: string; // ISO yyyy-mm-dd
  amountMinor: number; // positive magnitude
  type: 'debit' | 'credit';
  categoryId: string | null;
  description: string;
}

/** Sum of debit amounts. */
export function sumSpend(txns: TxnFact[]): number {
  return txns.reduce((acc, t) => (t.type === 'debit' ? acc + t.amountMinor : acc), 0);
}

/** Sum of credit amounts. */
export function sumIncome(txns: TxnFact[]): number {
  return txns.reduce((acc, t) => (t.type === 'credit' ? acc + t.amountMinor : acc), 0);
}

/** Month-over-month delta as a fraction. (current − prior) / prior. 0 when prior is 0. */
export function deltaPct(current: number, prior: number): number {
  if (prior === 0) return current === 0 ? 0 : 1;
  return (current - prior) / prior;
}

/** Group debits by categoryId; returns Map<categoryId|null, amountMinor>. */
export function spendByCategory(txns: TxnFact[]): Map<string | null, number> {
  const map = new Map<string | null, number>();
  for (const t of txns) {
    if (t.type !== 'debit') continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountMinor);
  }
  return map;
}

/** Group by yyyy-MM period → { spendMinor, incomeMinor }. */
export function monthlyTrend(txns: TxnFact[]): Map<string, { spend: number; income: number }> {
  const map = new Map<string, { spend: number; income: number }>();
  for (const t of txns) {
    const period = t.txnDate.slice(0, 7); // yyyy-MM
    const entry = map.get(period) ?? { spend: 0, income: 0 };
    if (t.type === 'debit') entry.spend += t.amountMinor;
    else entry.income += t.amountMinor;
    map.set(period, entry);
  }
  return map;
}

/**
 * Cumulative net cashflow per month over a set of months (ascending).
 * Returns TimePoint-like { date, valueMinor } where value is the running Σ(income − spend).
 */
export function cumulativeNetCashflow(
  trend: Map<string, { spend: number; income: number }>,
  months: string[],
): { date: string; valueMinor: number }[] {
  let running = 0;
  return months.map((period) => {
    const entry = trend.get(period) ?? { spend: 0, income: 0 };
    running += entry.income - entry.spend;
    // Anchor each point to the last day of its month.
    return { date: `${period}-01`, valueMinor: running };
  });
}

// ---------------------------------------------------------------------------
// DB-backed actions
// ---------------------------------------------------------------------------

function resolveRange(range?: DateRange): { from: string; to: string } {
  const now = new Date();
  const to = range?.to ?? format(now, 'yyyy-MM-dd');
  const from = range?.from ?? format(subMonths(startOfMonth(now), 11), 'yyyy-MM-dd');
  return { from, to };
}

async function fetchTxns(from: string, to: string): Promise<TxnFact[]> {
  const rows = await db
    .select({
      txnDate: transactions.txnDate,
      amountMinor: transactions.amountMinor,
      type: transactions.type,
      categoryId: transactions.categoryId,
      description: transactions.description,
    })
    .from(transactions)
    .where(and(gte(transactions.txnDate, from), lte(transactions.txnDate, to)))
    .orderBy(asc(transactions.txnDate));
  return rows;
}

export async function getOverview(): Promise<OverviewSummary> {
  const now = new Date();

  // Portfolio value.
  const portfolio = await getPortfolio();
  const currency = portfolio.currency;
  const portfolioValueMinor = portfolio.totalValueMinor;

  // Total debt.
  const debtRows = await db.select({ balanceMinor: debts.balanceMinor }).from(debts);
  const totalDebtMinor = debtRows.reduce((acc, d) => acc + d.balanceMinor, 0);

  // v1: net worth = portfolio − debt (no cash account tracked).
  const netWorthMinor = portfolioValueMinor - totalDebtMinor;

  // Current vs previous month spend.
  const curFrom = format(startOfMonth(now), 'yyyy-MM-dd');
  const curTo = format(endOfMonth(now), 'yyyy-MM-dd');
  const prevMonth = subMonths(now, 1);
  const prevFrom = format(startOfMonth(prevMonth), 'yyyy-MM-dd');
  const prevTo = format(endOfMonth(prevMonth), 'yyyy-MM-dd');

  const curTxns = await fetchTxns(curFrom, curTo);
  const prevTxns = await fetchTxns(prevFrom, prevTo);
  const monthSpendMinor = sumSpend(curTxns);
  const monthSpendDeltaPct = deltaPct(monthSpendMinor, sumSpend(prevTxns));

  // Net-worth series proxy: cumulative net cashflow over the last 12 months.
  const seriesFrom = format(subMonths(startOfMonth(now), 11), 'yyyy-MM-dd');
  const seriesTo = curTo;
  const seriesTxns = await fetchTxns(seriesFrom, seriesTo);
  const trend = monthlyTrend(seriesTxns);
  const months = lastNMonths(now, 12);
  const netWorthSeries = cumulativeNetCashflow(trend, months);

  return {
    currency,
    netWorthMinor,
    portfolioValueMinor,
    monthSpendMinor,
    totalDebtMinor,
    monthSpendDeltaPct,
    netWorthSeries,
  };
}

export async function getSpendByCategory(range?: DateRange): Promise<CategorySpend[]> {
  const { from, to } = resolveRange(range);

  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      name: categories.name,
      color: categories.color,
      amountMinor: sql<number>`sum(${transactions.amountMinor})::bigint`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        eq(transactions.type, 'debit'),
        gte(transactions.txnDate, from),
        lte(transactions.txnDate, to),
      ),
    )
    .groupBy(transactions.categoryId, categories.name, categories.color);

  const withNumbers = rows.map((r) => ({
    categoryId: r.categoryId,
    name: r.name ?? 'Uncategorized',
    color: r.color,
    amountMinor: Number(r.amountMinor),
  }));

  const total = withNumbers.reduce((acc, r) => acc + r.amountMinor, 0);

  return withNumbers
    .map((r) => ({ ...r, pct: total > 0 ? r.amountMinor / total : 0 }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

export async function getSpendTrend(range?: DateRange): Promise<SpendTrendPoint[]> {
  const { from, to } = resolveRange(range);
  const txns = await fetchTxns(from, to);
  const trend = monthlyTrend(txns);

  // Build a contiguous month list across the range so gaps render as zeros.
  const months = monthsBetween(from, to);
  return months.map((period) => {
    const entry = trend.get(period) ?? { spend: 0, income: 0 };
    return { period, spendMinor: entry.spend, incomeMinor: entry.income };
  });
}

export async function getTopMerchants(
  range?: DateRange,
  limit = 10,
): Promise<MerchantSpend[]> {
  const { from, to } = resolveRange(range);

  const rows = await db
    .select({
      description: transactions.description,
      amountMinor: sql<number>`sum(${transactions.amountMinor})::bigint`,
      count: sql<number>`count(*)::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, 'debit'),
        gte(transactions.txnDate, from),
        lte(transactions.txnDate, to),
      ),
    )
    .groupBy(transactions.description)
    .orderBy(desc(sql`sum(${transactions.amountMinor})`))
    .limit(limit);

  return rows.map((r) => ({
    description: r.description,
    amountMinor: Number(r.amountMinor),
    count: Number(r.count),
  }));
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

/** The last N month keys (yyyy-MM) ending with the month of `end`, ascending. */
export function lastNMonths(end: Date, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(format(subMonths(startOfMonth(end), i), 'yyyy-MM'));
  }
  return out;
}

/** All month keys (yyyy-MM) from `from` to `to` inclusive, ascending. */
export function monthsBetween(from: string, to: string): string[] {
  const start = startOfMonth(new Date(from));
  const end = startOfMonth(new Date(to));
  const out: string[] = [];
  let cursor = start;
  // Guard against inverted ranges / runaway loops.
  for (let i = 0; i < 600 && cursor.getTime() <= end.getTime(); i++) {
    out.push(format(cursor, 'yyyy-MM'));
    cursor = startOfMonth(subMonths(cursor, -1));
  }
  return out;
}
