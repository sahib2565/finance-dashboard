/**
 * Database schema — implements docs/DATA_MODEL.md.
 *
 * Conventions:
 *  - Money is stored as INTEGER MINOR UNITS (e.g. cents) in `bigint` columns named `*_minor`.
 *  - `quantity` is `numeric` (fractional shares allowed).
 *  - `cost_basis_minor` is the TOTAL cost basis for the position/lot (not per-share).
 *  - Calendar events use `date`; machine events use `timestamptz`.
 *  - Every importable row carries a deterministic `dedupe_key` (see DATA_MODEL §6) so re-imports upsert.
 */
import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const txnTypeEnum = pgEnum('txn_type', ['debit', 'credit']);
export const matchTypeEnum = pgEnum('match_type', ['contains', 'equals', 'regex']);
export const amountSignEnum = pgEnum('amount_sign', ['any', 'debit', 'credit']);
export const assetTypeEnum = pgEnum('asset_type', ['equity', 'etf', 'crypto', 'other']);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------
// One shared bucket for this single-user app; no client-supplied keys or IPs.
export const loginAttempts = pgTable('login_attempts', {
  key: text('key').primaryKey(),
  attempts: integer('attempts').notNull(),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, {
    onDelete: 'set null',
  }),
  color: text('color'),
  icon: text('icon'),
  isIncome: boolean('is_income').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const categorizationRules = pgTable('categorization_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  matchType: matchTypeEnum('match_type').notNull().default('contains'),
  pattern: text('pattern').notNull(),
  amountSign: amountSignEnum('amount_sign').notNull().default('any'),
  categoryId: uuid('category_id')
    .notNull()
    .references(() => categories.id, { onDelete: 'cascade' }),
  priority: integer('priority').notNull().default(100),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    txnDate: date('txn_date').notNull(),
    description: text('description').notNull(),
    rawDescription: text('raw_description'),
    // Stored as positive magnitude; direction is carried by `type`.
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    type: txnTypeEnum('type').notNull(),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    categoryLocked: boolean('category_locked').notNull().default(false),
    // false = a family member's transaction (excluded from the personal budget).
    isPersonal: boolean('is_personal').notNull().default(true),
    debtId: uuid('debt_id').references((): AnyPgColumn => debts.id, { onDelete: 'set null' }),
    account: text('account'),
    dedupeKey: text('dedupe_key').notNull(),
    sourceFile: text('source_file'),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('transactions_dedupe_key_uq').on(t.dedupeKey),
    index('transactions_txn_date_idx').on(t.txnDate),
    index('transactions_category_id_idx').on(t.categoryId),
    index('transactions_debt_id_idx').on(t.debtId),
  ],
);

export const securities = pgTable(
  'securities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticker: text('ticker').notNull(),
    name: text('name'),
    // Exchange label from the CSV (e.g. 'XETR', 'MILANO BORSA'); '' = US/unspecified.
    // A ticker can list on multiple exchanges, so identity is (ticker, exchange).
    exchange: text('exchange').notNull().default(''),
    assetType: assetTypeEnum('asset_type').notNull().default('equity'),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('securities_ticker_exchange_uq').on(t.ticker, t.exchange)],
);

export const holdings = pgTable(
  'holdings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securities.id, { onDelete: 'cascade' }),
    quantity: numeric('quantity', { precision: 20, scale: 8 }).notNull(),
    // TOTAL cost basis for the position/lot, in minor units.
    costBasisMinor: bigint('cost_basis_minor', { mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    purchaseDate: date('purchase_date'),
    account: text('account'),
    dedupeKey: text('dedupe_key').notNull(),
    sourceFile: text('source_file'),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('holdings_dedupe_key_uq').on(t.dedupeKey)],
);

export const priceSnapshots = pgTable(
  'price_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    securityId: uuid('security_id')
      .notNull()
      .references(() => securities.id, { onDelete: 'cascade' }),
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    source: text('source'),
  },
  (t) => [index('price_snapshots_security_captured_idx').on(t.securityId, t.capturedAt)],
);

export const debts = pgTable('debts', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  // European loan model: a fixed monthly payment over a remaining term at a TAEG rate.
  monthlyPaymentMinor: bigint('monthly_payment_minor', { mode: 'number' }).notNull(),
  taeg: numeric('taeg', { precision: 6, scale: 3 }).notNull().default('0'),
  monthsTotal: integer('months_total').notNull(),
  // Original date of the tracked repayment plan; edits preserve its payment history.
  startDate: date('start_date').notNull(),
  // Progress carried forward from the previous calendar-based estimate at upgrade.
  openingPaidMinor: bigint('opening_paid_minor', { mode: 'number' }).notNull().default(0),
  paymentTrackingStartDate: date('payment_tracking_start_date').notNull().default(sql`CURRENT_DATE`),
  currency: char('currency', { length: 3 }).notNull().default('EUR'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const debtPayments = pgTable('debt_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  debtId: uuid('debt_id')
    .notNull()
    .references(() => debts.id, { onDelete: 'cascade' }),
  paidOn: date('paid_on').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  principalMinor: bigint('principal_minor', { mode: 'number' }),
  interestMinor: bigint('interest_minor', { mode: 'number' }),
});

export const projectionScenarios = pgTable('projection_scenarios', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  annualReturnPct: numeric('annual_return_pct', { precision: 6, scale: 3 }).notNull(),
  monthlyContributionMinor: bigint('monthly_contribution_minor', { mode: 'number' })
    .notNull()
    .default(0),
  horizonYears: integer('horizon_years').notNull(),
  volatilityPct: numeric('volatility_pct', { precision: 6, scale: 3 }),
  extra: jsonb('extra'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable('settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  baseCurrency: char('base_currency', { length: 3 }).notNull().default('EUR'),
  defaultReturnPct: numeric('default_return_pct', { precision: 6, scale: 3 }).notNull().default('7'),
  defaultContributionMinor: bigint('default_contribution_minor', { mode: 'number' })
    .notNull()
    .default(0),
  priceRefreshMinutes: integer('price_refresh_minutes').notNull().default(15),
  theme: text('theme').notNull().default('dark'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cashAccounts = pgTable('cash_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  balanceMinor: bigint('balance_minor', { mode: 'number' }).notNull().default(0),
  currency: char('currency', { length: 3 }).notNull().default('EUR'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assets = pgTable('assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  valueMinor: bigint('value_minor', { mode: 'number' }).notNull(),
  currency: char('currency', { length: 3 }).notNull().default('EUR'),
  annualChangePct: numeric('annual_change_pct', { precision: 7, scale: 3 }).notNull().default('0'),
  valuationDate: date('valuation_date').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('assets_value_range', sql`${t.valueMinor} >= 0 AND ${t.valueMinor} <= 100000000000000`),
  check('assets_rate_range', sql`${t.annualChangePct} >= -100 AND ${t.annualChangePct} <= 1000`),
]);

export const netWorthObjectives = pgTable('net_worth_objectives', {
  metric: text('metric', { enum: ['netWorth', 'portfolio', 'cash', 'debt'] }).notNull().default('netWorth'),
  startingValueMinor: bigint('starting_value_minor', { mode: 'number' }),
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  scope: text('scope', { enum: ['yearly', 'lifetime'] }).notNull(),
  year: integer('year'),
  targetMinor: bigint('target_minor', { mode: 'number' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  completedNetWorthMinor: bigint('completed_net_worth_minor', { mode: 'number' }),
  // Prevent an in-flight valuation from completing a goal whose target was edited.
  version: integer('version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('objectives_target_range', sql`${t.targetMinor} >= 0 AND ${t.targetMinor} <= 100000000000000 AND (${t.metric} = 'debt' OR ${t.targetMinor} > 0)`),
  check('objectives_metric', sql`${t.metric} IN ('netWorth', 'portfolio', 'cash', 'debt')`),
  check('objectives_starting_value', sql`${t.startingValueMinor} IS NULL OR (${t.metric} = 'debt' AND ${t.startingValueMinor} >= 0)`),
  check('objectives_scope_year', sql`(${t.scope} = 'lifetime' AND ${t.year} IS NULL) OR (${t.scope} = 'yearly' AND ${t.year} IS NOT NULL AND ${t.year} BETWEEN 2000 AND 9999)`),
  check('objectives_completion_pair', sql`(${t.completedAt} IS NULL AND ${t.completedNetWorthMinor} IS NULL) OR (${t.completedAt} IS NOT NULL AND ${t.completedNetWorthMinor} IS NOT NULL AND ((${t.metric} = 'debt' AND ${t.completedNetWorthMinor} >= 0 AND ${t.completedNetWorthMinor} <= ${t.targetMinor}) OR (${t.metric} <> 'debt' AND ${t.completedNetWorthMinor} >= ${t.targetMinor})))`),
]);

// ---------------------------------------------------------------------------
// Relations (used by the drizzle query API; ignored by migration generation)
// ---------------------------------------------------------------------------
export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'category_parent',
  }),
  transactions: many(transactions),
  rules: many(categorizationRules),
}));

export const categorizationRulesRelations = relations(categorizationRules, ({ one }) => ({
  category: one(categories, {
    fields: [categorizationRules.categoryId],
    references: [categories.id],
  }),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  category: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id],
  }),
}));

export const securitiesRelations = relations(securities, ({ many }) => ({
  holdings: many(holdings),
  prices: many(priceSnapshots),
}));

export const holdingsRelations = relations(holdings, ({ one }) => ({
  security: one(securities, { fields: [holdings.securityId], references: [securities.id] }),
}));

export const priceSnapshotsRelations = relations(priceSnapshots, ({ one }) => ({
  security: one(securities, { fields: [priceSnapshots.securityId], references: [securities.id] }),
}));

export const debtsRelations = relations(debts, ({ many }) => ({
  payments: many(debtPayments),
}));

export const debtPaymentsRelations = relations(debtPayments, ({ one }) => ({
  debt: one(debts, { fields: [debtPayments.debtId], references: [debts.id] }),
}));

// ---------------------------------------------------------------------------
// Inferred row types
// ---------------------------------------------------------------------------
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type CategorizationRule = typeof categorizationRules.$inferSelect;
export type NewCategorizationRule = typeof categorizationRules.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Security = typeof securities.$inferSelect;
export type NewSecurity = typeof securities.$inferInsert;
export type Holding = typeof holdings.$inferSelect;
export type NewHolding = typeof holdings.$inferInsert;
export type PriceSnapshot = typeof priceSnapshots.$inferSelect;
export type NewPriceSnapshot = typeof priceSnapshots.$inferInsert;
export type Debt = typeof debts.$inferSelect;
export type NewDebt = typeof debts.$inferInsert;
export type DebtPayment = typeof debtPayments.$inferSelect;
export type ProjectionScenario = typeof projectionScenarios.$inferSelect;
export type NewProjectionScenario = typeof projectionScenarios.$inferInsert;
export type Settings = typeof settings.$inferSelect;
export type CashAccountRow = typeof cashAccounts.$inferSelect;
