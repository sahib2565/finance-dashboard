import { sql } from 'drizzle-orm';
import type { db } from '@/lib/db';

export type LedgerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Serialize loan/transaction edits for this single-user ledger, including moves
 * between debts, so competing payments cannot both use the same remaining balance.
 */
export async function lockDebtLedger(tx: LedgerTransaction) {
  await tx.execute(sql`select pg_advisory_xact_lock(716029411)`);
}

export class DebtPaymentError extends Error {}
