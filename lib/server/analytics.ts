/**
 * Analytics aggregations (TASK_BOARD T3.8).
 *
 *  - getOverview(): KPI bundle (net worth, cash, month spend, portfolio value, total debt) +
 *    the monthly budget (income − contribution) + a last-12-month net-worth series.
 *  - getSpendByCategory(range): debits grouped by category with share-of-total.
 *  - getSpendTrend(range): monthly spend + income (last 12 months by default).
 *  - getTopMerchants(range, limit): debits grouped by description.
 *
 * Net worth = Σ(cash accounts) + portfolio + estimated assets − Σ(debt remaining).
 * Family-tagged transactions (`is_personal = false`) are excluded from ALL Overview and
 *   Spending analytics (budget, monthly spend/income, net-worth cashflow series, category
 *   breakdowns, trends, top merchants, and spending period months).
 * "Transfers"-category transactions are excluded everywhere — they move money between
 *   your own accounts, so they count as neither spend nor income.
 * netWorthSeries = last-12-months CUMULATIVE net cashflow (Σ income − Σ spend), a proxy
 *   for net-worth-over-time until historical balance snapshots exist.
 *
 * Pure aggregation helpers (DB-free) are exported so the math is unit-testable.
 */
import { and, asc, desc, eq, gte, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns';

import { db } from '@/lib/db';
import { categories, settings, transactions } from '@/lib/db/schema';
import type {
  CategorySpend,
  DateRange,
  MerchantSpend,
  OverviewSummary,
  SpendTrendPoint,
} from '@/lib/types';

import { getPortfolio } from './portfolio';
import { listDebts } from './debt';
import { cashTotalMinor } from './cash';
import { getAssetsSummary } from './assets';

// ---------------------------------------------------------------------------
// Pure aggregation helpers (DB-free, testable)
// ---------------------------------------------------------------------------

export interface TxnFact {
  txnDate: string; // ISO yyyy-mm-dd
  amountMinor: number; // positive magnitude
  type: 'debit' | 'credit';
  categoryId: string | null;
  description: string;
  isPersonal: boolean;
}

/** Keep only personal, non-transfer transactions for analytics aggregations. */
export function excludeFamilyAndTransfers(
  txns: TxnFact[],
  transferIds: ReadonlySet<string>,
): TxnFact[] {
  return txns.filter((t) => t.isPersonal && !(t.categoryId != null && transferIds.has(t.categoryId)));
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
    return { date: `${period}-01`, valueMinor: running };
  });
}

/** Per-month net cashflow (income − spend) over the given months. */
export function monthlyNet(
  trend: Map<string, { spend: number; income: number }>,
  months: string[],
): { date: string; valueMinor: number }[] {
  return months.map((period) => {
    const entry = trend.get(period) ?? { spend: 0, income: 0 };
    return { date: `${period}-01`, valueMinor: entry.income - entry.spend };
  });
}

// ---------------------------------------------------------------------------
// DB-backed actions
// ---------------------------------------------------------------------------

export function resolveRange(range?: DateRange): { from: string; to: string } {
  const now = new Date();
  // Default the upper bound to the END of the current month, not today. Capping at
  // "today" silently drops transactions dated later in the current month (e.g. a
  // salary posted on the 3rd when it's the 2nd), which would make the current month
  // vanish from the spend-vs-income trend.
  const to = range?.to ?? format(endOfMonth(now), 'yyyy-MM-dd');
  const from = range?.from ?? format(subMonths(startOfMonth(now), 11), 'yyyy-MM-dd');
  return { from, to };
}

/** Category ids named "Transfers" (case-insensitive) — excluded from spend/income. */
async function transferCategoryIds(): Promise<string[]> {
  const rows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`lower(${categories.name}) = 'transfers'`);
  return rows.map((r) => r.id);
}

/** SQL predicate excluding transfer-category rows (keeps NULL/uncategorized). */
function excludeTransfersSql(ids: string[]) {
  if (ids.length === 0) return undefined;
  return or(isNull(transactions.categoryId), notInArray(transactions.categoryId, ids));
}

async function fetchTxns(from: string, to: string): Promise<TxnFact[]> {
  const rows = await db
    .select({
      txnDate: transactions.txnDate,
      amountMinor: transactions.amountMinor,
      type: transactions.type,
      categoryId: transactions.categoryId,
      description: transactions.description,
      isPersonal: transactions.isPersonal,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.isPersonal, true),
        gte(transactions.txnDate, from),
        lte(transactions.txnDate, to),
      ),
    )
    .orderBy(asc(transactions.txnDate));
  return rows;
}

export async function getOverview(): Promise<OverviewSummary> {
  const now = new Date();

  // Portfolio value.
  const portfolio = await getPortfolio();
  const currency = portfolio.currency;
  const portfolioValueMinor = portfolio.totalValueMinor;

  // Total debt = remaining balances after opening progress and linked payments.
  const debtList = await listDebts();
  const totalDebtMinor = debtList.reduce((acc, d) => acc + d.remainingMinor, 0);

  // Combined cash across all bank accounts.
  const cashMinor = await cashTotalMinor();

  const assetsValueMinor = (await getAssetsSummary(currency)).totalValueMinor;
  // User-entered assets are separate from bank balances and Portfolio holdings.
  const netWorthMinor = cashMinor + portfolioValueMinor + assetsValueMinor - totalDebtMinor;

  // Monthly contribution (the projections assumption) from settings.
  const settingsRows = await db
    .select({ contribution: settings.defaultContributionMinor })
    .from(settings)
    .limit(1);
  const monthlyContributionMinor = settingsRows[0]?.contribution ?? 0;

  // Family transactions and Transfers are excluded from all spend/income analytics.
  const transferIds = new Set(await transferCategoryIds());

  // Current vs previous month — personal, non-transfer transactions only.
  const curFrom = format(startOfMonth(now), 'yyyy-MM-dd');
  const curTo = format(endOfMonth(now), 'yyyy-MM-dd');
  const prevMonth = subMonths(now, 1);
  const prevFrom = format(startOfMonth(prevMonth), 'yyyy-MM-dd');
  const prevTo = format(endOfMonth(prevMonth), 'yyyy-MM-dd');

  const curTxns = excludeFamilyAndTransfers(await fetchTxns(curFrom, curTo), transferIds);
  const prevTxns = excludeFamilyAndTransfers(await fetchTxns(prevFrom, prevTo), transferIds);
  const monthSpendMinor = sumSpend(curTxns);
  const monthIncomeMinor = sumIncome(curTxns);
  const monthSpendDeltaPct = deltaPct(monthSpendMinor, sumSpend(prevTxns));

  // Net-worth series proxy (personal, non-transfer txns): cumulative net cashflow over 12 months.
  const seriesFrom = format(subMonths(startOfMonth(now), 11), 'yyyy-MM-dd');
  const seriesTo = curTo;
  const seriesTxns = excludeFamilyAndTransfers(await fetchTxns(seriesFrom, seriesTo), transferIds);
  const trend = monthlyTrend(seriesTxns);
  const months = lastNMonths(now, 12);
  const netWorthSeries = cumulativeNetCashflow(trend, months);
  const monthlyCashflow = monthlyNet(trend, months);

  return {
    currency,
    netWorthMinor,
    cashMinor,
    portfolioValueMinor,
    assetsValueMinor,
    monthSpendMinor,
    monthIncomeMinor,
    monthlyContributionMinor,
    totalDebtMinor,
    monthSpendDeltaPct,
    netWorthSeries,
    monthlyCashflow,
  };
}

/** Distinct months (yyyy-MM) that have any personal transactions, newest first. */
export async function listTransactionMonths(): Promise<string[]> {
  const rows = await db
    .select({ m: sql<string>`to_char(${transactions.txnDate}, 'YYYY-MM')` })
    .from(transactions)
    .where(eq(transactions.isPersonal, true))
    .groupBy(sql`to_char(${transactions.txnDate}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${transactions.txnDate}, 'YYYY-MM') desc`);
  return rows.map((r) => r.m);
}

export async function getSpendByCategory(range?: DateRange): Promise<CategorySpend[]> {
  const { from, to } = resolveRange(range);
  const transferIds = await transferCategoryIds();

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
        eq(transactions.isPersonal, true),
        eq(transactions.type, 'debit'),
        gte(transactions.txnDate, from),
        lte(transactions.txnDate, to),
        excludeTransfersSql(transferIds),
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
  const transferIds = new Set(await transferCategoryIds());
  const txns = excludeFamilyAndTransfers(await fetchTxns(from, to), transferIds);
  const trend = monthlyTrend(txns);

  const months = monthsBetween(from, to);
  return months.map((period) => {
    const entry = trend.get(period) ?? { spend: 0, income: 0 };
    return { period, spendMinor: entry.spend, incomeMinor: entry.income };
  });
}

export async function getTopMerchants(range?: DateRange, limit = 10): Promise<MerchantSpend[]> {
  const { from, to } = resolveRange(range);
  const transferIds = await transferCategoryIds();

  const rows = await db
    .select({
      description: transactions.description,
      amountMinor: sql<number>`sum(${transactions.amountMinor})::bigint`,
      count: sql<number>`count(*)::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.isPersonal, true),
        eq(transactions.type, 'debit'),
        gte(transactions.txnDate, from),
        lte(transactions.txnDate, to),
        excludeTransfersSql(transferIds),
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
  for (let i = 0; i < 600 && cursor.getTime() <= end.getTime(); i++) {
    out.push(format(cursor, 'yyyy-MM'));
    cursor = startOfMonth(subMonths(cursor, -1));
  }
  return out;
}
