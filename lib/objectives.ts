import { z } from 'zod';
import type { ObjectiveMetric, ObjectiveView, OverviewSummary } from '@/lib/types';

export const OBJECTIVE_LABELS: Record<ObjectiveMetric, string> = {
  netWorth: 'Net worth', portfolio: 'Portfolio', cash: 'Cash', debt: 'Debt',
};
export type ObjectiveSnapshot = Pick<OverviewSummary, 'currency' | 'netWorthMinor' | 'portfolioValueMinor' | 'cashMinor' | 'totalDebtMinor'>;
export function objectiveValue(snapshot: ObjectiveSnapshot, metric: ObjectiveMetric): number {
  return { netWorth: snapshot.netWorthMinor, portfolio: snapshot.portfolioValueMinor,
    cash: snapshot.cashMinor, debt: snapshot.totalDebtMinor }[metric];
}

export const objectiveInputSchema = z.object({
  id: z.uuid().optional(),
  metric: z.enum(['netWorth', 'portfolio', 'cash', 'debt']).default('netWorth'),
  name: z.string().trim().min(1, 'Enter an objective name').max(120),
  scope: z.enum(['yearly', 'lifetime']),
  year: z.number().int().min(2000).max(9999).nullable(),
  targetMinor: z.number().int().nonnegative().max(100_000_000_000_000),
}).refine(input => input.metric === 'debt' || input.targetMinor > 0, {
  message: 'Enter a target greater than zero (debt targets may be zero)', path: ['targetMinor'],
}).refine(input => input.scope === 'yearly' ? input.year !== null : input.year === null, {
  message: 'Choose a year for yearly objectives only', path: ['year'],
});

export interface ObjectiveRecord {
  id: string; name: string; scope: 'yearly' | 'lifetime'; year: number | null;
  metric: ObjectiveMetric; startingValueMinor: number | null;
  targetMinor: number; currency: string;
  // Legacy database column now records the selected metric's observed balance.
  completedAt: Date | null; completedNetWorthMinor: number | null;
}

export function isObjectiveEligible(row: ObjectiveRecord, now: Date): boolean {
  return row.scope === 'lifetime' || row.year === now.getUTCFullYear();
}
function validValue(row: ObjectiveRecord, value: number | null): value is number {
  return value !== null && Number.isSafeInteger(value) && (row.metric !== 'debt' || value >= 0);
}

/** Completion is observed in the selected UTC year, never inferred historically. */
export function canCompleteObjective(row: ObjectiveRecord, value: number | null, now: Date): boolean {
  return row.completedAt === null && validValue(row, value) && isObjectiveEligible(row, now) &&
    (row.metric === 'debt' ? value <= row.targetMinor : value >= row.targetMinor);
}

export function objectiveView(row: ObjectiveRecord, value: number | null, now: Date): ObjectiveView {
  const status = row.completedAt ? 'completed' : row.scope === 'yearly' && row.year! < now.getUTCFullYear()
    ? 'expired' : row.scope === 'yearly' && row.year! > now.getUTCFullYear() ? 'upcoming' : 'active';
  const current = status === 'expired' || !validValue(row, value) ? null : value;
  const debt = row.metric === 'debt';
  const baseline = row.startingValueMinor;
  const progress = current === null ? null : !debt ? current / row.targetMinor * 100
    : baseline === null ? null : current <= row.targetMinor ? 100
    : baseline <= row.targetMinor ? 0 : (baseline - current) / (baseline - row.targetMinor) * 100;
  return {
    id: row.id, name: row.name, scope: row.scope, year: row.year, targetMinor: row.targetMinor, currency: row.currency,
    metric: row.metric, startingValueMinor: baseline,
    completedAt: row.completedAt?.toISOString() ?? null, completedValueMinor: row.completedNetWorthMinor,
    currentValueMinor: current,
    remainingMinor: status === 'completed' ? 0 : current === null ? null : Math.max(0, debt ? current - row.targetMinor : row.targetMinor - current),
    progressPct: status === 'completed' ? 100 : progress === null ? null : Math.max(0, Math.min(100, progress)),
    status,
  };
}

export class ObjectiveError extends Error {}
