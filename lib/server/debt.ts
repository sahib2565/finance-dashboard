/**
 * Debt engine — European model (TASK_BOARD T3.6, revised).
 *
 * A debt is a fixed monthly payment over a remaining term ("months left") at a TAEG
 * (Tasso/Taux Annuel Effectif Global = effective annual rate). From those inputs:
 *   - totalSum   = monthlyPayment × monthsTotal           (total still to pay)
 *   - principal  = present value of the annuity at TAEG    (what you actually owe today)
 *   - interest   = totalSum − principal
 *   - completion auto-advances as whole months elapse since startDate, so payments
 *     "subtract" automatically over time.
 *
 * Money is INTEGER MINOR UNITS. TAEG is an effective annual percent (e.g. 8.25).
 * The pure helpers are exported so the math is unit-testable without a DB.
 */
import { eq } from 'drizzle-orm';
import { addMonths, format } from 'date-fns';

import { db } from '@/lib/db';
import { debts } from '@/lib/db/schema';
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
}

/** Compose a DebtView (all derived fields) from a stored row. Pure. */
export function toDebtView(row: DebtRow, now: Date = new Date()): DebtView {
  const monthsTotal = Math.max(0, Math.trunc(row.monthsTotal));
  const payment = Math.max(0, row.monthlyPaymentMinor);

  const totalSumMinor = payment * monthsTotal;
  const monthsPaid = Math.min(monthsElapsed(row.startDate, now), monthsTotal);
  const monthsRemaining = monthsTotal - monthsPaid;
  const paidMinor = payment * monthsPaid;
  const remainingMinor = Math.max(0, totalSumMinor - paidMinor);
  const completionPct = monthsTotal > 0 ? monthsPaid / monthsTotal : 0;
  const principalMinor = presentValueMinor(payment, row.taeg, monthsTotal);
  const totalInterestMinor = Math.max(0, totalSumMinor - principalMinor);

  let payoffDate: string | null = null;
  const start = new Date(row.startDate);
  if (!Number.isNaN(start.getTime()) && monthsTotal > 0) {
    payoffDate = format(addMonths(start, monthsTotal), 'yyyy-MM-dd');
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
  const rows = await db.select().from(debts).orderBy(debts.createdAt);
  return rows.map((r) =>
    toDebtView({
      id: r.id,
      name: r.name,
      monthlyPaymentMinor: r.monthlyPaymentMinor,
      taeg: Number(r.taeg),
      monthsTotal: r.monthsTotal,
      startDate: r.startDate,
      currency: r.currency,
    }),
  );
}

export async function upsertDebt(input: DebtInput): Promise<{ id: string }> {
  const today = format(new Date(), 'yyyy-MM-dd');
  const base = {
    name: input.name,
    monthlyPaymentMinor: input.monthlyPaymentMinor,
    taeg: String(input.taeg),
    monthsTotal: Math.max(0, Math.trunc(input.monthsTotal)),
    currency: input.currency ?? 'EUR',
  };

  if (input.id) {
    // On edit, only reset startDate if one is explicitly provided (preserves auto-progress).
    const setValues = input.startDate ? { ...base, startDate: input.startDate } : base;
    const updated = await db
      .update(debts)
      .set(setValues)
      .where(eq(debts.id, input.id))
      .returning({ id: debts.id });
    if (updated[0]) return { id: updated[0].id };
  }

  const inserted = await db
    .insert(debts)
    .values({ ...base, startDate: input.startDate ?? today })
    .returning({ id: debts.id });
  return { id: inserted[0]!.id };
}

export async function deleteDebt(id: string): Promise<void> {
  await db.delete(debts).where(eq(debts.id, id));
}
