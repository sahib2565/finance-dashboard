'use server';
/**
 * Debt actions (TASK_BOARD T3.6). Wrappers over lib/server/debt.ts.
 */
import {
  deleteDebt as deleteDebtImpl,
  listDebts as listDebtsImpl,
  upsertDebt as upsertDebtImpl,
} from '@/lib/server/debt';
import type { DebtInput, DebtView } from '@/lib/types';

export async function listDebts(): Promise<DebtView[]> {
  return listDebtsImpl();
}

export async function upsertDebt(input: DebtInput): Promise<{ id: string }> {
  return upsertDebtImpl(input);
}

export async function deleteDebt(id: string): Promise<void> {
  return deleteDebtImpl(id);
}
