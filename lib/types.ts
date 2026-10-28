/**
 * Canonical DTOs shared across server actions and UI — the API contract (docs T0.4).
 * Backend implements functions returning these shapes; Frontend consumes them.
 * Keep these stable: changing a shape is a contract change (update both sides + the doc).
 */

export interface DateRange {
  from?: string; // ISO date
  to?: string; // ISO date
}

export type ObjectiveMetric = 'netWorth' | 'portfolio' | 'cash' | 'debt';

export interface ObjectiveInput {
  metric: ObjectiveMetric;
  id?: string;
  name: string;
  scope: 'yearly' | 'lifetime';
  year: number | null;
  targetMinor: number;
}
export interface ObjectiveView extends ObjectiveInput {
  id: string;
  currency: string;
  completedAt: string | null;
  completedValueMinor: number | null;
  startingValueMinor: number | null;
  currentValueMinor: number | null;
  remainingMinor: number | null;
  progressPct: number | null;
  status: 'active' | 'completed' | 'upcoming' | 'expired';
}
export interface ObjectiveSectionData {
  objectives: ObjectiveView[];
  currentYear: number;
  currency: string;
  valuationAvailable: boolean;
}

// ---- CSV import ----
export type ColumnMapping = Record<string, string>; // canonicalKey -> csvHeader
export interface ImportError {
  row: number;
  message: string;
}
export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
  errors: ImportError[];
}

// ---- Overview / analytics ----
export interface TimePoint {
  date: string; // ISO date
  valueMinor: number;
}
export interface OverviewSummary {
  currency: string;
  netWorthMinor: number;
  cashMinor: number;
  portfolioValueMinor: number;
  assetsValueMinor: number; // estimated value of manually tracked assets, in base currency
  monthSpendMinor: number; // personal-only, this month
  monthIncomeMinor: number; // personal income, this month
  monthlyContributionMinor: number; // from settings (the projections contribution)
  totalDebtMinor: number;
  monthSpendDeltaPct: number; // vs previous month, as a fraction (0.12 = +12%)
  netWorthSeries: TimePoint[]; // cumulative net cashflow (KPI sparkline)
  monthlyCashflow: TimePoint[]; // per-month income − spending (Overview chart)
}

// ---- Manually valued assets (separate from market holdings) ----
export interface AssetInput {
  id?: string;
  name: string;
  valueMinor: number;
  currency: string;
  annualChangePct: number;
  valuationDate: string;
  notes?: string | null;
}
export interface AssetView extends AssetInput {
  id: string;
  notes: string | null;
}
export interface AssetsSummary {
  currency: string;
  asOf: string;
  fxAsOf: string | null;
  totalValueMinor: number;
  nextYearValueMinor: number;
  annualChangeMinor: number;
  assets: Array<AssetView & {
    estimatedValueMinor: number;
    nextYearValueMinor: number;
    baseValueMinor: number;
    baseNextYearValueMinor: number;
  }>;
}
export interface CategorySpend {
  categoryId: string | null;
  name: string;
  color: string | null;
  amountMinor: number;
  pct: number; // share of total, 0..1
}
export interface SpendTrendPoint {
  period: string; // e.g. "2026-03"
  spendMinor: number;
  incomeMinor: number;
}
export interface MerchantSpend {
  description: string;
  amountMinor: number;
  count: number;
}

// ---- Portfolio ----
export interface HoldingView {
  id: string;
  ticker: string;
  exchange: string;
  name: string | null;
  account: string | null;
  quantity: number;
  /** Original purchase cost and currency, preserved for editing. */
  costBasisMinor: number;
  baseCostBasisMinor: number;
  /** Quote price remains in its original currency; market value and gains use the base currency. */
  priceCurrency: string;
  priceMinor: number | null;
  marketValueMinor: number;
  gainMinor: number;
  gainPct: number; // 0..1 fraction
  currency: string;
  priceAsOf: string | null; // ISO timestamp
  stale: boolean;
}
export interface HoldingInput {
  id?: string;
  ticker: string;
  exchange?: string;
  quantity: number;
  /** Average price per share ("medium price"), in minor units. Cost basis = qty × this. */
  unitCostMinor: number;
  account?: string | null;
  currency?: string;
}
export interface AllocationSlice {
  label: string;
  valueMinor: number;
  pct: number; // 0..1
}
export interface PortfolioSummary {
  currency: string;
  fxAsOf?: string | null;
  asOf: string | null;
  totalValueMinor: number;
  totalCostMinor: number;
  totalGainMinor: number;
  totalGainPct: number;
  holdings: HoldingView[];
  allocation: AllocationSlice[];
}

// ---- Debt (European model: monthly payment + TAEG + months left) ----
export interface DebtView {
  id: string;
  name: string;
  monthlyPaymentMinor: number;
  taeg: number; // effective annual rate %, e.g. 8.25
  monthsTotal: number; // installments tracked (the "months left" entered at creation)
  monthsPaid: number; // whole installments covered by opening progress + linked payments
  monthsRemaining: number;
  totalSumMinor: number; // monthlyPayment × monthsTotal
  paidMinor: number; // opening progress + linked transaction amounts (includes partial payments)
  openingPaidMinor: number;
  linkedPaidMinor: number;
  paymentTrackingStartDate: string;
  remainingMinor: number; // totalSum − paid
  completionPct: number; // 0..1
  principalMinor: number; // present value via TAEG
  totalInterestMinor: number; // totalSum − principal
  startDate: string; // ISO date
  payoffDate: string | null; // estimated from months remaining, assuming continued monthly payments
  currency: string;
}
export interface DebtInput {
  id?: string;
  name: string;
  monthlyPaymentMinor: number;
  taeg: number;
  monthsTotal: number; // "months left"
  startDate?: string; // defaults to today on create
  currency?: string;
}

// ---- Cash / bank accounts ----
export interface CashAccount {
  id: string;
  name: string;
  balanceMinor: number;
  currency: string;
}
export interface CashAccountInput {
  id?: string;
  name: string;
  balanceMinor: number;
  currency?: string;
}

// ---- Projections ----
export interface ProjectionInput {
  currentValueMinor: number;
  annualReturnPct: number;
  monthlyContributionMinor: number;
  horizonYears: number;
  volatilityPct?: number;
  monteCarlo?: boolean;
}
export interface ProjectionPoint {
  year: number;
  valueMinor: number;
  contributedMinor: number;
  p10?: number;
  p50?: number;
  p90?: number;
}
export interface ProjectionResult {
  points: ProjectionPoint[];
  finalValueMinor: number;
  totalContributedMinor: number;
  totalGrowthMinor: number;
}
export interface ProjectionScenarioView extends ProjectionInput {
  id: string;
  name: string;
}

// ---- Transactions ----
export type TxnType = 'debit' | 'credit';
export interface TransactionQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string | null;
  from?: string;
  to?: string;
  account?: string;
  type?: TxnType;
}
export interface TransactionView {
  id: string;
  txnDate: string;
  description: string;
  amountMinor: number;
  type: TxnType;
  currency: string;
  account: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryLocked: boolean;
  isPersonal: boolean;
  debtId: string | null;
  debtName: string | null;
}
export interface TransactionTotals {
  currency: string;
  incomeMinor: number;
  spendingMinor: number;
  netMinor: number;
}
export interface PaginatedTransactions {
  rows: TransactionView[];
  total: number;
  page: number;
  pageSize: number;
}
export interface PaginatedTransactionsWithTotals extends PaginatedTransactions {
  totals: TransactionTotals[];
}
export interface TransactionInput {
  id?: string;
  txnDate: string; // ISO yyyy-mm-dd
  description: string;
  amountMinor: number; // positive magnitude; direction carried by `type`
  type: TxnType;
  categoryId?: string | null;
  debtId?: string | null;
  account?: string | null;
  isPersonal: boolean;
  currency?: string;
}

// ---- Categories & rules ----
export interface CategoryView {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  isIncome: boolean;
  parentId: string | null;
}
export interface RuleInput {
  pattern: string;
  matchType: 'contains' | 'equals' | 'regex';
  amountSign: 'any' | 'debit' | 'credit';
  categoryId: string;
  priority?: number;
}

// ---- Settings ----
export interface SettingsView {
  baseCurrency: string;
  defaultReturnPct: number;
  defaultContributionMinor: number;
  priceRefreshMinutes: number;
  theme: string;
}
export type SettingsInput = Partial<SettingsView>;
