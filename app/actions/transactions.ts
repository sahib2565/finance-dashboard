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
  PaginatedTransactionsWithTotals,
  RuleInput,
  TransactionInput,
  TransactionQuery,
} from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/server/session';
import { DebtPaymentError } from '@/lib/server/debt-ledger';

function refreshLedger() {
  for (const path of ['/transactions', '/debt', '/spending', '/']) revalidatePath(path);
}

export async function listTransactions(query?: TransactionQuery): Promise<PaginatedTransactionsWithTotals> {
  await requireSession();
  return listTransactionsImpl(query);
}

export async function setTransactionCategory(
  id: string,
  categoryId: string | null,
): Promise<void> {
  await requireSession();
  await setTransactionCategoryImpl(id, categoryId);
  refreshLedger();
}

export async function listCategories(): Promise<CategoryView[]> {
  await requireSession();
  return listCategoriesImpl();
}

export async function createRule(input: RuleInput): Promise<{ id: string; recategorized: number }> {
  await requireSession();
  const result = await createRuleImpl(input);
  refreshLedger();
  return result;
}

export async function upsertTransaction(input: TransactionInput): Promise<{ id: string } | { error: string }> {
  await requireSession();
  try {
    const result = await upsertTransactionImpl(input);
    refreshLedger();
    return result;
  } catch (error) {
    if (error instanceof DebtPaymentError) return { error: error.message };
    throw error;
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  await requireSession();
  await deleteTransactionImpl(id);
  refreshLedger();
}

export async function setTransactionPersonal(id: string, isPersonal: boolean): Promise<void> {
  await requireSession();
  await setTransactionPersonalImpl(id, isPersonal);
  refreshLedger();
}
