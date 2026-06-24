/**
 * Debt engine (TASK_BOARD T3.6).
 *
 * Pure amortization math + DB-backed list/upsert/delete.
 *
 * Money is INTEGER MINOR UNITS throughout. APR is a percent (e.g. 19.99).
 *
 * Conventions:
 *  - monthlyInterestMinor = round(balance * apr/100 / 12)
 *  - The amortization schedule applies a fixed monthly `payment` (the min payment).
 *    Each period: interest = round(balance * monthlyRate); principal = payment − interest;
 *    balance -= principal. The final payment is trimmed so the balance lands exactly on 0.
 *  - If payment <= the first month's interest the debt never amortizes → payoff fields are null
 *    and the schedule is empty.
 *  - The schedule is capped at MAX_MONTHS (600 = 50 years) to bound runaway/very-long loans.
 */
import { and, eq } from 'drizzle-orm';
import Decimal from 'decimal.js';
import { addMonths, format } from 'date-fns';

import { db } from '@/lib/db';
import { debts } from '@/lib/db/schema';
import type { AmortizationRow, DebtInput, DebtType, DebtView } from '@/lib/types';

export const MAX_MONTHS = 600;

/** Monthly interest accrued on a balance at a given APR, in minor units (rounded). */
export function monthlyInterestMinor(balanceMinor: number, apr: number): number {
  if (balanceMinor <= 0 || apr <= 0) return 0;
  return new Decimal(balanceMinor).times(apr).div(100).div(12).round().toNumber();
}

export interface AmortizationResult {
  schedule: AmortizationRow[];
  monthsToPayoff: number | null;
  payoffDate: string | null;
  totalInterestMinor: number;
  /** true when the payment can never cover the monthly interest. */
  neverPaysOff: boolean;
}

export interface AmortizationParams {
  balanceMinor: number;
  apr: number;
  paymentMinor: number;
  /** Date the schedule starts from (first payment is one month later). Defaults to now. */
  startDate?: Date;
}

/**
 * Build a month-by-month amortization schedule.
 *
 * Pure + deterministic. Period 1's date is one month after `startDate`.
 */
export function buildAmortizationSchedule({
  balanceMinor,
  apr,
  paymentMinor,
  startDate = new Date(),
}: AmortizationParams): AmortizationResult {
  const empty: AmortizationResult = {
    schedule: [],
    monthsToPayoff: null,
    payoffDate: null,
    totalInterestMinor: 0,
    neverPaysOff: false,
  };

  // Nothing owed → already paid off.
  if (balanceMinor <= 0) return empty;

  // No/invalid payment can never reduce the balance.
  if (paymentMinor <= 0) return { ...empty, neverPaysOff: true };

  const monthlyRate = new Decimal(apr).div(100).div(12); // fraction per month

  // If the (rounded) first-month interest meets or exceeds the payment, the balance
  // never decreases → never pays off. (Zero-interest loans always pay off.)
  const firstInterest = monthlyRate.lte(0)
    ? 0
    : new Decimal(balanceMinor).times(monthlyRate).round().toNumber();
  if (firstInterest >= paymentMinor) {
    return { ...empty, neverPaysOff: true };
  }

  const schedule: AmortizationRow[] = [];
  let balance = balanceMinor;
  let totalInterest = 0;

  for (let period = 1; period <= MAX_MONTHS && balance > 0; period++) {
    const interest = monthlyRate.lte(0)
      ? 0
      : new Decimal(balance).times(monthlyRate).round().toNumber();

    // The last payment is whatever clears the balance (principal + interest), so we
    // never overpay into a negative balance.
    let payment = paymentMinor;
    let principal = payment - interest;
    if (principal >= balance) {
      principal = balance;
      payment = principal + interest;
    }

    balance -= principal;
    totalInterest += interest;

    schedule.push({
      period,
      date: format(addMonths(startDate, period), 'yyyy-MM-dd'),
      paymentMinor: payment,
      principalMinor: principal,
      interestMinor: interest,
      balanceMinor: balance,
    });
  }

  // Hit the cap without clearing → treat as effectively never paying off within the horizon.
  if (balance > 0) {
    return {
      schedule,
      monthsToPayoff: null,
      payoffDate: null,
      totalInterestMinor: totalInterest,
      neverPaysOff: true,
    };
  }

  const last = schedule[schedule.length - 1]!;
  return {
    schedule,
    monthsToPayoff: schedule.length,
    payoffDate: last.date,
    totalInterestMinor: totalInterest,
    neverPaysOff: false,
  };
}

/** Compose a DebtView (with computed fields + schedule) from a stored debt row. */
export function toDebtView(row: {
  id: string;
  name: string;
  type: DebtType;
  balanceMinor: number;
  currency: string;
  apr: number;
  minPaymentMinor: number;
  dueDay: number | null;
}): DebtView {
  const amort = buildAmortizationSchedule({
    balanceMinor: row.balanceMinor,
    apr: row.apr,
    paymentMinor: row.minPaymentMinor,
  });
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    balanceMinor: row.balanceMinor,
    currency: row.currency,
    apr: row.apr,
    minPaymentMinor: row.minPaymentMinor,
    monthlyInterestMinor: monthlyInterestMinor(row.balanceMinor, row.apr),
    payoffDate: amort.payoffDate,
    monthsToPayoff: amort.monthsToPayoff,
    totalInterestMinor: amort.totalInterestMinor,
    dueDay: row.dueDay,
    schedule: amort.schedule,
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
      type: r.type,
      balanceMinor: r.balanceMinor,
      currency: r.currency,
      apr: Number(r.apr),
      minPaymentMinor: r.minPaymentMinor,
      dueDay: r.dueDay,
    }),
  );
}

export async function upsertDebt(input: DebtInput): Promise<{ id: string }> {
  const values = {
    name: input.name,
    type: input.type,
    balanceMinor: input.balanceMinor,
    currency: input.currency ?? 'USD',
    apr: String(input.apr),
    minPaymentMinor: input.minPaymentMinor,
    dueDay: input.dueDay ?? null,
  };

  if (input.id) {
    const updated = await db
      .update(debts)
      .set(values)
      .where(eq(debts.id, input.id))
      .returning({ id: debts.id });
    if (updated[0]) return { id: updated[0].id };
    // Fall through to insert if the id didn't exist.
  }

  const inserted = await db.insert(debts).values(values).returning({ id: debts.id });
  return { id: inserted[0]!.id };
}

export async function deleteDebt(id: string): Promise<void> {
  await db.delete(debts).where(and(eq(debts.id, id)));
}
