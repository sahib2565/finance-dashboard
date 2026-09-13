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
import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/server/session';

export async function listDebts(): Promise<DebtView[]> {
  await requireSession();
  return listDebtsImpl();
}

export async function upsertDebt(input: DebtInput): Promise<{ id: string }> {
  await requireSession();
  const result = await upsertDebtImpl(input);
  for (const path of ['/debt', '/transactions', '/']) revalidatePath(path);
  return result;
}

export async function deleteDebt(id: string): Promise<void> {
  await requireSession();
  await deleteDebtImpl(id);
  for (const path of ['/debt', '/transactions', '/']) revalidatePath(path);
}
