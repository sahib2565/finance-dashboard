import { z } from 'zod';
import type { ObjectiveView } from '@/lib/types';

export const objectiveInputSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, 'Enter an objective name').max(120),
  scope: z.enum(['yearly', 'lifetime']),
  year: z.number().int().min(2000).max(9999).nullable(),
  targetMinor: z.number().int().positive('Enter a target greater than zero').max(100_000_000_000_000),
}).refine(input => input.scope === 'yearly' ? input.year !== null : input.year === null, {
  message: 'Choose a year for yearly objectives only', path: ['year'],
});

export interface ObjectiveRecord {
  id: string; name: string; scope: 'yearly' | 'lifetime'; year: number | null;
  targetMinor: number; currency: string;
  completedAt: Date | null; completedNetWorthMinor: number | null;
}

/** Completion is observed within the selected UTC calendar year, never inferred
 * from today's net worth for an earlier or future year.
 */
export function canCompleteObjective(row: ObjectiveRecord, netWorthMinor: number | null, now: Date): boolean {
  return row.completedAt === null && netWorthMinor !== null && Number.isSafeInteger(netWorthMinor) &&
    netWorthMinor >= row.targetMinor && (row.scope === 'lifetime' || row.year === now.getUTCFullYear());
}

export function objectiveView(row: ObjectiveRecord, netWorthMinor: number | null, now: Date): ObjectiveView {
  const status = row.completedAt ? 'completed' : row.scope === 'yearly' && row.year! < now.getUTCFullYear()
    ? 'expired' : row.scope === 'yearly' && row.year! > now.getUTCFullYear() ? 'upcoming' : 'active';
  // Historical progress cannot be reconstructed from a current balance.
  const current = status === 'expired' || netWorthMinor === null || !Number.isSafeInteger(netWorthMinor) ? null : netWorthMinor;
  return {
    id: row.id, name: row.name, scope: row.scope, year: row.year, targetMinor: row.targetMinor, currency: row.currency,
    completedAt: row.completedAt?.toISOString() ?? null, completedNetWorthMinor: row.completedNetWorthMinor,
    currentNetWorthMinor: current,
    remainingMinor: status === 'completed' ? 0 : current === null ? null : Math.max(0, row.targetMinor - current),
    progressPct: status === 'completed' ? 100 : current === null ? null : Math.max(0, Math.min(100, current / row.targetMinor * 100)),
    status,
  };
}

export class ObjectiveError extends Error {}
