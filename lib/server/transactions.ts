/**
 * Transaction listing + category listing (TASK_BOARD T3.3 / T5.6 read paths),
 * plus manual mutations: add/edit/delete a transaction and the per-row
 * personal/family flag.
 */
import { randomUUID } from 'node:crypto';

import { and, asc, count, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm';

import { db } from '@/lib/db';
import { categories, transactions } from '@/lib/db/schema';
import type {
  CategoryView,
  PaginatedTransactions,
  TransactionInput,
  TransactionQuery,
  TransactionView,
} from '@/lib/types';

import { applyRulesToTransactions } from './categorize';
import { normalizeDate } from './ingestion';

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export async function listTransactions(
  query: TransactionQuery = {},
): Promise<PaginatedTransactions> {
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

  const totalRows = await db
    .select({ value: count() })
    .from(transactions)
    .where(where);
  const total = Number(totalRows[0]?.value ?? 0);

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
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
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
  }));

  return { rows: view, total, page, pageSize };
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

  const categoryId = input.categoryId ?? null;
  const values = {
    txnDate,
    description,
    rawDescription: description,
    amountMinor,
    currency: (input.currency ?? 'EUR').toUpperCase(),
    type: input.type,
    categoryId,
    categoryLocked: categoryId != null,
    isPersonal: input.isPersonal,
    account: input.account?.trim() || null,
  };

  if (input.id) {
    const updated = await db
      .update(transactions)
      .set(values)
      .where(eq(transactions.id, input.id))
      .returning({ id: transactions.id });
    if (updated[0]) {
      if (categoryId == null) await bestEffortCategorize([updated[0].id]);
      return { id: updated[0].id };
    }
    // Fall through to insert if the id no longer exists.
  }

  const inserted = await db
    .insert(transactions)
    .values({
      ...values,
      dedupeKey: `manual:${randomUUID()}`,
      sourceFile: 'manual',
    })
    .returning({ id: transactions.id });
  const id = inserted[0]!.id;

  if (categoryId == null) await bestEffortCategorize([id]);
  return { id };
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.delete(transactions).where(eq(transactions.id, id));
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
