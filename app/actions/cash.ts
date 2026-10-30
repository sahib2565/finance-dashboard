'use server';
import { requireSession } from '@/lib/server/session';
/**
 * Cash / bank account actions. Combined balance feeds net worth (analytics).
 */
import {
  deleteCashAccount as deleteCashAccountImpl,
  listCashAccounts as listCashAccountsImpl,
  upsertCashAccount as upsertCashAccountImpl,
} from '@/lib/server/cash';
import type { CashAccount, CashAccountInput } from '@/lib/types';

export async function listCashAccounts(): Promise<CashAccount[]> {
  await requireSession();
  return listCashAccountsImpl();
}

export async function upsertCashAccount(input: CashAccountInput): Promise<{ id: string }> {
  await requireSession();
  return upsertCashAccountImpl(input);
}

export async function deleteCashAccount(id: string): Promise<void> {
  await requireSession();
  return deleteCashAccountImpl(id);
}
