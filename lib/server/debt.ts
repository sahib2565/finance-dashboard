/**
 * Debt engine — European model (TASK_BOARD T3.6, revised).
 *
 * A debt is a fixed monthly payment over a remaining term ("months left") at a TAEG
 * (Tasso/Taux Annuel Effectif Global = effective annual rate). From those inputs:
 *   - totalSum   = monthlyPayment × monthsTotal           (total still to pay)
 *   - principal  = present value of the annuity at TAEG    (what you actually owe today)
 *   - interest   = totalSum − principal
 *   - completion uses preserved opening progress plus explicitly linked transactions.
 *     Calendar time alone never records a payment.
 *
 * Money is INTEGER MINOR UNITS. TAEG is an effective annual percent (e.g. 8.25).
 * The pure helpers are exported so the math is unit-testable without a DB.
 */
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { addMonths, format } from 'date-fns';

import { db } from '@/lib/db';
import { debts, transactions } from '@/lib/db/schema';
import { DebtPaymentError, lockDebtLedger } from './debt-ledger';
import type { DebtInput, DebtView } from '@/lib/types';

/** Effective monthly rate from an effective annual TAEG percent. */
export function monthlyRateFromTaeg(taeg: number): number {
  if (taeg <= 0) return 0;
  return Math.pow(1 + taeg / 100, 1 / 12) - 1;
}

/**
 * Present value (current principal) of `months` fixed payments at the given TAEG.
 * With no interest this is simply payment × months. Returns integer minor units.
 */
export function presentValueMinor(paymentMinor: number, taeg: number, months: number): number {
  if (months <= 0 || paymentMinor <= 0) return 0;
  const i = monthlyRateFromTaeg(taeg);
  if (i <= 0) return paymentMinor * months;
  const pv = (paymentMinor * (1 - Math.pow(1 + i, -months))) / i;
  return Math.round(pv);
}

/** Whole months elapsed since an ISO date (never negative). */
export function monthsElapsed(startISO: string, now: Date = new Date()): number {
  const start = new Date(startISO);
  if (Number.isNaN(start.getTime())) return 0;
  let months =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1; // monthly anniversary not yet reached
  return Math.max(0, months);
}

export interface DebtRow {
  id: string;
  name: string;
  monthlyPaymentMinor: number;
  taeg: number;
  monthsTotal: number;
  startDate: string;
  currency: string;
  openingPaidMinor?: number;
  paymentTrackingStartDate?: string;
}

/** Compose a DebtView (all derived fields) from a stored row. Pure. */
export function toDebtView(row: DebtRow, now: Date = new Date(), linkedPaidMinor = 0): DebtView {
  const monthsTotal = Math.max(0, Math.trunc(row.monthsTotal));
  const payment = Math.max(0, row.monthlyPaymentMinor);

  const totalSumMinor = payment * monthsTotal;
  const openingPaidMinor = Math.max(0, row.openingPaidMinor ?? 0);
  const paidMinor = Math.min(totalSumMinor, openingPaidMinor + Math.max(0, linkedPaidMinor));
  const remainingMinor = Math.max(0, totalSumMinor - paidMinor);
  const monthsRemaining = payment > 0 ? Math.ceil(remainingMinor / payment) : 0;
  const monthsPaid = monthsTotal - monthsRemaining;
  const completionPct = totalSumMinor > 0 ? paidMinor / totalSumMinor : 0;
  const principalMinor = presentValueMinor(payment, row.taeg, monthsTotal);
  const totalInterestMinor = Math.max(0, totalSumMinor - principalMinor);

  let payoffDate: string | null = null;
  const start = new Date(row.startDate);
  if (!Number.isNaN(start.getTime()) && monthsTotal > 0) {
    payoffDate = remainingMinor === 0 ? null : format(addMonths(now, monthsRemaining), 'yyyy-MM-dd');
  }

  return {
    id: row.id,
    name: row.name,
    monthlyPaymentMinor: payment,
    taeg: row.taeg,
    monthsTotal,
    monthsPaid,
    monthsRemaining,
    totalSumMinor,
    paidMinor,
    openingPaidMinor,
    linkedPaidMinor,
    paymentTrackingStartDate: row.paymentTrackingStartDate ?? row.startDate,
    remainingMinor,
    completionPct,
    principalMinor,
    totalInterestMinor,
    startDate: row.startDate,
    payoffDate,
    currency: row.currency,
  };
}

// ---------------------------------------------------------------------------
// DB-backed operations
// ---------------------------------------------------------------------------

export async function listDebts(): Promise<DebtView[]> {
  // One statement gives a consistent snapshot of debt terms and their payments.
  const rows = await db.select({
    debt: debts,
    // Explicit outer qualification is required inside this correlated subquery:
    // Drizzle otherwise removes the table qualifier for a single-table select.
    linkedPaid: sql<string>`coalesce((select sum(t.amount_minor) from transactions t
      where t.debt_id = "debts"."id" and t.type = 'debit'
      and t.currency = "debts"."currency"
      and t.txn_date >= "debts"."payment_tracking_start_date" and t.txn_date <= CURRENT_DATE), 0)`,
  }).from(debts).orderBy(debts.createdAt);
  return rows.map(({ debt: r, linkedPaid }) => toDebtView({
    ...r, taeg: Number(r.taeg),
  }, new Date(), Number(linkedPaid)));
}

const debtInputSchema = z.object({
  id: z.uuid().optional(), name: z.string().trim().min(1).max(120),
  monthlyPaymentMinor: z.number().int().positive().max(1_000_000_000_000),
  taeg: z.number().finite().min(0).max(100),
  monthsTotal: z.number().int().min(1).max(600),
  startDate: z.iso.date().optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default('EUR'),
});

export async function upsertDebt(input: DebtInput): Promise<{ id: string }> {
  const parsed = debtInputSchema.parse(input);
  const today = new Date().toISOString().slice(0, 10);
  if (parsed.startDate && parsed.startDate > today) throw new DebtPaymentError('Debt start date cannot be in the future');
  const { id, startDate, ...fields } = parsed;
  const base = { ...fields, taeg: String(parsed.taeg) };
  if (!Number.isSafeInteger(parsed.monthlyPaymentMinor * parsed.monthsTotal)) throw new DebtPaymentError('Debt total is too large');
  return db.transaction(async tx => {
    await lockDebtLedger(tx);
    if (id) {
      const [old] = await tx.select().from(debts).where(eq(debts.id, id));
      if (!old) throw new DebtPaymentError('Debt no longer exists');
      const [sum] = await tx.select({ total: sql<string>`coalesce(sum(${transactions.amountMinor}),0)`, count: sql<number>`count(*)::int` })
        .from(transactions).where(eq(transactions.debtId, id));
      if (base.currency !== old.currency && (old.openingPaidMinor > 0 || sum.count > 0)) {
        throw new DebtPaymentError('Currency cannot change after payments have been recorded');
      }
      if (startDate && startDate !== old.startDate) throw new DebtPaymentError('Keep the original start date when editing a debt');
      if (base.monthlyPaymentMinor * base.monthsTotal < old.openingPaidMinor + Number(sum.total)) {
        throw new DebtPaymentError('Debt total cannot be lower than payments already recorded');
      }
      const [row] = await tx.update(debts).set(base).where(eq(debts.id, id)).returning({ id: debts.id });
      return row;
    }
    const [row] = await tx.insert(debts).values({ ...base, startDate: startDate ?? today, paymentTrackingStartDate: startDate ?? today })
      .returning({ id: debts.id });
    return row;
  });
}

export async function deleteDebt(id: string): Promise<void> {
  z.uuid().parse(id);
  await db.transaction(async tx => {
    await lockDebtLedger(tx);
    // FK SET NULL detaches transactions; the expense and Debt category remain.
    await tx.delete(debts).where(eq(debts.id, id));
  });
}
