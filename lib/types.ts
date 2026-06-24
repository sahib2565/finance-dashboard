/**
 * Canonical DTOs shared across server actions and UI — the API contract (docs T0.4).
 * Backend implements functions returning these shapes; Frontend consumes them.
 * Keep these stable: changing a shape is a contract change (update both sides + the doc).
 */

export interface DateRange {
  from?: string; // ISO date
  to?: string; // ISO date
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
  portfolioValueMinor: number;
  monthSpendMinor: number;
  totalDebtMinor: number;
  monthSpendDeltaPct: number; // vs previous month, as a fraction (0.12 = +12%)
  netWorthSeries: TimePoint[];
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
  name: string | null;
  quantity: number;
  costBasisMinor: number;
  priceMinor: number | null;
  marketValueMinor: number;
  gainMinor: number;
  gainPct: number; // 0..1 fraction
  currency: string;
  priceAsOf: string | null; // ISO timestamp
  stale: boolean;
}
export interface AllocationSlice {
  label: string;
  valueMinor: number;
  pct: number; // 0..1
}
export interface PortfolioSummary {
  currency: string;
  asOf: string | null;
  totalValueMinor: number;
  totalCostMinor: number;
  totalGainMinor: number;
  totalGainPct: number;
  holdings: HoldingView[];
  allocation: AllocationSlice[];
}

// ---- Debt ----
export type DebtType = 'credit_card' | 'loan' | 'mortgage' | 'other';
export interface AmortizationRow {
  period: number;
  date: string;
  paymentMinor: number;
  principalMinor: number;
  interestMinor: number;
  balanceMinor: number;
}
export interface DebtView {
  id: string;
  name: string;
  type: DebtType;
  balanceMinor: number;
  currency: string;
  apr: number; // percent, e.g. 19.99
  minPaymentMinor: number;
  monthlyInterestMinor: number;
  payoffDate: string | null;
  monthsToPayoff: number | null;
  totalInterestMinor: number;
  dueDay: number | null;
  schedule?: AmortizationRow[];
}
export interface DebtInput {
  id?: string;
  name: string;
  type: DebtType;
  balanceMinor: number;
  currency?: string;
  apr: number;
  minPaymentMinor: number;
  dueDay?: number | null;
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
}
export interface PaginatedTransactions {
  rows: TransactionView[];
  total: number;
  page: number;
  pageSize: number;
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
