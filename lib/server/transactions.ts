/**
 * Transaction listing + category listing (TASK_BOARD T3.3 / T5.6 read paths).
 * Filtering, search, and pagination over transactions; flat category list for the UI.
 */
import { and, asc, count, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm';

import { db } from '@/lib/db';
import { categories, transactions } from '@/lib/db/schema';
import type {
  CategoryView,
  PaginatedTransactions,
  TransactionQuery,
  TransactionView,
} from '@/lib/types';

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
