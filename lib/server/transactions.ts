/**
 * Transaction listing + category listing (TASK_BOARD T3.3 / T5.6 read paths),
 * plus manual mutations: add/edit/delete a transaction and the per-row
 * personal/family flag.
 */
import { randomUUID } from 'node:crypto';

import { and, asc, count, desc, eq, gte, ilike, lte, or, sql, ne, type SQL } from 'drizzle-orm';

import { db } from '@/lib/db';
import { categories, transactions, debts } from '@/lib/db/schema';
import type {
  CategoryView,
  PaginatedTransactionsWithTotals,
  TransactionInput,
  TransactionQuery,
  TransactionView,
} from '@/lib/types';

import { applyRulesToTransactions } from './categorize';
import { normalizeDate } from './ingestion';
import { z } from 'zod';
import { DebtPaymentError, lockDebtLedger } from './debt-ledger';

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export async function listTransactions(
  query: TransactionQuery = {},
): Promise<PaginatedTransactionsWithTotals> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));
  const offset = (page - 1) * pageSize;

  const filters: SQL[] = [];
  if (query.search) {
    const term = `%${query.search}%`;
    const searchClause = or(
      ilike(transactions.description, term),
      ilike(transactions.rawDescription, term),
    );
    if (searchClause) filters.push(searchClause);
  }
  if (query.categoryId !== undefined && query.categoryId !== null) {
    filters.push(eq(transactions.categoryId, query.categoryId));
  }
  if (query.from) filters.push(gte(transactions.txnDate, query.from));
  if (query.to) filters.push(lte(transactions.txnDate, query.to));
  if (query.account) filters.push(eq(transactions.account, query.account));
  if (query.type) filters.push(eq(transactions.type, query.type));

  const where = filters.length ? and(...filters) : undefined;

  // Aggregate the same filtered set before pagination, keeping currencies separate.
  const totalRows = await db
    .select({
      currency: transactions.currency,
      value: count(),
      incomeMinor: sql<string>`coalesce(sum(${transactions.amountMinor}) filter (where ${transactions.type} = 'credit'), 0)`,
      spendingMinor: sql<string>`coalesce(sum(${transactions.amountMinor}) filter (where ${transactions.type} = 'debit'), 0)`,
    })
    .from(transactions)
    .where(where)
    .groupBy(transactions.currency)
    .orderBy(asc(transactions.currency));
  const total = totalRows.reduce((sum, row) => sum + Number(row.value), 0);
  const totals = totalRows.map((row) => {
    const incomeMinor = Number(row.incomeMinor);
    const spendingMinor = Number(row.spendingMinor);
    return { currency: row.currency, incomeMinor, spendingMinor, netMinor: incomeMinor - spendingMinor };
  });

  const rows = await db
    .select({
      id: transactions.id,
      txnDate: transactions.txnDate,
      description: transactions.description,
      amountMinor: transactions.amountMinor,
      type: transactions.type,
      currency: transactions.currency,
      account: transactions.account,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
      categoryLocked: transactions.categoryLocked,
      isPersonal: transactions.isPersonal,
      debtId: transactions.debtId,
      debtName: debts.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(debts, eq(transactions.debtId, debts.id))
    .where(where)
    .orderBy(desc(transactions.txnDate), desc(transactions.importedAt))
    .limit(pageSize)
    .offset(offset);

  const view: TransactionView[] = rows.map((r) => ({
    id: r.id,
    txnDate: r.txnDate,
    description: r.description,
    amountMinor: r.amountMinor,
    type: r.type,
    currency: r.currency,
    account: r.account,
    categoryId: r.categoryId,
    categoryName: r.categoryName,
    categoryColor: r.categoryColor,
    categoryLocked: r.categoryLocked,
    isPersonal: r.isPersonal,
    debtId: r.debtId,
    debtName: r.debtName,
  }));

  return { rows: view, total, totals, page, pageSize };
}

export async function listCategories(): Promise<CategoryView[]> {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      color: categories.color,
      icon: categories.icon,
      isIncome: categories.isIncome,
      parentId: categories.parentId,
    })
    .from(categories)
    .orderBy(asc(categories.name));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    icon: r.icon,
    isIncome: r.isIncome,
    parentId: r.parentId,
  }));
}

// ---------------------------------------------------------------------------
// Manual mutations (add / edit / delete / personal flag)
// ---------------------------------------------------------------------------

/**
 * Create or update a transaction from the manual dialog.
 *
 * - Manual inserts get a random `manual:` dedupe key (two identical manual entries are
 *   both kept — unlike CSV rows, a human typing the same thing twice means two rows).
 * - Choosing a category manually LOCKS it (survives rules + re-imports); clearing it
 *   unlocks and lets the rules engine have another go.
 */
export async function upsertTransaction(input: TransactionInput): Promise<{ id: string }> {
  const description = input.description.replace(/\s+/g, ' ').trim();
  if (!description) throw new Error('Description is required');

  const txnDate = normalizeDate(input.txnDate);
  if (!txnDate) throw new Error(`Invalid date: "${input.txnDate}"`);

  const amountMinor = Math.abs(Math.round(input.amountMinor));
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    throw new Error('Amount must be greater than zero');
  }

  if (!Number.isSafeInteger(amountMinor)) throw new Error('Amount is too large');
  if (input.id) z.uuid().parse(input.id);
  if (input.debtId) z.uuid().parse(input.debtId);
  if (input.categoryId) z.uuid().parse(input.categoryId);
  z.enum(['debit', 'credit']).parse(input.type);
  z.boolean().parse(input.isPersonal);
  const currency = z.string().regex(/^[A-Z]{3}$/).parse((input.currency ?? 'EUR').trim().toUpperCase());

  const result = await db.transaction(async tx => {
    await lockDebtLedger(tx);
    const [old] = input.id ? await tx.select().from(transactions).where(eq(transactions.id, input.id)) : [];
    if (input.id && !old) throw new DebtPaymentError('Transaction no longer exists');
    // Undefined preserves a link for older callers; null explicitly unlinks it.
    const debtId = input.debtId === undefined ? (old?.debtId ?? null) : input.debtId;
    let categoryId = input.categoryId ?? null;
    if (debtId) {
      const [debt] = await tx.select().from(debts).where(eq(debts.id, debtId));
      if (!debt) throw new DebtPaymentError('The selected debt no longer exists');
      if (input.type !== 'debit') throw new DebtPaymentError('A debt payment must be an expense');
      if (currency !== debt.currency) throw new DebtPaymentError(`Use ${debt.currency} for this debt payment`);
      if (txnDate < debt.paymentTrackingStartDate) {
        throw new DebtPaymentError(`Payments for this debt can be linked from ${debt.paymentTrackingStartDate}. Earlier payments are already covered by the opening progress.`);
      }
      if (txnDate > new Date().toISOString().slice(0, 10)) throw new DebtPaymentError('Only payments already made can be linked to a debt');
      const [sum] = await tx.select({ paid: sql<string>`coalesce(sum(${transactions.amountMinor}), 0)` })
        .from(transactions).where(and(eq(transactions.debtId, debtId), input.id ? ne(transactions.id, input.id) : undefined));
      const available = debt.monthlyPaymentMinor * debt.monthsTotal - debt.openingPaidMinor - Number(sum.paid);
      if (amountMinor > available) throw new DebtPaymentError('Payment exceeds the amount remaining on this debt');
      const [category] = await tx.select({ id: categories.id }).from(categories)
        .where(sql`lower(${categories.name}) = 'debt'`).orderBy(categories.createdAt).limit(1);
      if (!category) throw new DebtPaymentError('The Debt category is missing. Apply the database migration first.');
      categoryId = category.id;
    }
    const values = {
      txnDate, description, rawDescription: description, amountMinor, currency,
      type: input.type, categoryId, categoryLocked: categoryId != null,
      isPersonal: input.isPersonal, account: input.account?.trim() || null, debtId,
    };
    const [row] = old
      ? await tx.update(transactions).set(values).where(eq(transactions.id, old.id)).returning({ id: transactions.id })
      : await tx.insert(transactions).values({ ...values, dedupeKey: `manual:${randomUUID()}`, sourceFile: 'manual' }).returning({ id: transactions.id });
    return { id: row.id, categorize: categoryId == null };
  });
  if (result.categorize) await bestEffortCategorize([result.id]);
  return { id: result.id };
}

export async function deleteTransaction(id: string): Promise<void> {
  z.uuid().parse(id);
  await db.transaction(async tx => {
    await lockDebtLedger(tx);
    await tx.delete(transactions).where(eq(transactions.id, id));
  });
}

/** Flip a single transaction between personal and family. */
export async function setTransactionPersonal(id: string, isPersonal: boolean): Promise<void> {
  await db.update(transactions).set({ isPersonal }).where(eq(transactions.id, id));
}

/** Run the rules engine on the given rows; never fail the caller because of it. */
async function bestEffortCategorize(ids: string[]): Promise<void> {
  try {
    await applyRulesToTransactions(ids);
  } catch {
    /* categorization is best-effort */
  }
}
