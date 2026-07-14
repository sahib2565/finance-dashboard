'use server';
/**
 * Transaction & categorization actions (TASK_BOARD T3.3).
 * Listing/categories from lib/server/transactions.ts; mutations + rules from
 * lib/server/categorize.ts.
 */
import { createRule as createRuleImpl, setTransactionCategory as setTransactionCategoryImpl } from '@/lib/server/categorize';
import {
  deleteTransaction as deleteTransactionImpl,
  listCategories as listCategoriesImpl,
  listTransactions as listTransactionsImpl,
  setTransactionPersonal as setTransactionPersonalImpl,
  upsertTransaction as upsertTransactionImpl,
} from '@/lib/server/transactions';
import type {
  CategoryView,
  PaginatedTransactions,
  RuleInput,
  TransactionInput,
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

export async function upsertTransaction(input: TransactionInput): Promise<{ id: string }> {
  return upsertTransactionImpl(input);
}

export async function deleteTransaction(id: string): Promise<void> {
  return deleteTransactionImpl(id);
}

export async function setTransactionPersonal(id: string, isPersonal: boolean): Promise<void> {
  return setTransactionPersonalImpl(id, isPersonal);
}
