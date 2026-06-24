'use server';
/**
 * Transaction & categorization actions (TASK_BOARD T3.3).
 * Listing/categories from lib/server/transactions.ts; mutations + rules from
 * lib/server/categorize.ts.
 */
import { createRule as createRuleImpl, setTransactionCategory as setTransactionCategoryImpl } from '@/lib/server/categorize';
import {
  listCategories as listCategoriesImpl,
  listTransactions as listTransactionsImpl,
} from '@/lib/server/transactions';
import type {
  CategoryView,
  PaginatedTransactions,
  RuleInput,
  TransactionQuery,
} from '@/lib/types';

export async function listTransactions(query?: TransactionQuery): Promise<PaginatedTransactions> {
  return listTransactionsImpl(query);
}

export async function setTransactionCategory(
  id: string,
  categoryId: string | null,
): Promise<void> {
  return setTransactionCategoryImpl(id, categoryId);
}

export async function listCategories(): Promise<CategoryView[]> {
  return listCategoriesImpl();
}

export async function createRule(input: RuleInput): Promise<{ id: string; recategorized: number }> {
  return createRuleImpl(input);
}
