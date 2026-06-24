/**
 * Cash / bank accounts. The combined balance across all accounts feeds net worth.
 * Money is INTEGER MINOR UNITS.
 */
import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { cashAccounts } from '@/lib/db/schema';
import type { CashAccount, CashAccountInput } from '@/lib/types';

export async function listCashAccounts(): Promise<CashAccount[]> {
  const rows = await db.select().from(cashAccounts).orderBy(cashAccounts.createdAt);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    balanceMinor: r.balanceMinor,
    currency: r.currency,
  }));
}

/** Combined balance across all cash accounts, in minor units. */
export async function cashTotalMinor(): Promise<number> {
  const rows = await db.select({ balanceMinor: cashAccounts.balanceMinor }).from(cashAccounts);
  return rows.reduce((acc, r) => acc + r.balanceMinor, 0);
}

export async function upsertCashAccount(input: CashAccountInput): Promise<{ id: string }> {
  const values = {
    name: input.name,
    balanceMinor: input.balanceMinor,
    currency: input.currency ?? 'EUR',
    updatedAt: new Date(),
  };

  if (input.id) {
    const updated = await db
      .update(cashAccounts)
      .set(values)
      .where(eq(cashAccounts.id, input.id))
      .returning({ id: cashAccounts.id });
    if (updated[0]) return { id: updated[0].id };
  }

  const inserted = await db
    .insert(cashAccounts)
    .values(values)
    .returning({ id: cashAccounts.id });
  return { id: inserted[0]!.id };
}

export async function deleteCashAccount(id: string): Promise<void> {
  await db.delete(cashAccounts).where(eq(cashAccounts.id, id));
}
