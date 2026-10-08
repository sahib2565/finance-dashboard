import { describe, expect, it } from 'vitest';
import { canCompleteObjective, objectiveInputSchema, objectiveView, type ObjectiveRecord } from '@/lib/objectives';

const annual: ObjectiveRecord = {
  metric: 'netWorth', startingValueMinor: null, id: 'objective', name: 'First milestone', scope: 'yearly', year: 2026,
  targetMinor: 10_000_000, currency: 'EUR', completedAt: null, completedNetWorthMinor: null,
};
const now = new Date('2026-09-25T12:00:00Z');

describe('net-worth objective progress', () => {
  it('shows absolute net worth as progress, with amount still needed', () => {
    expect(objectiveView(annual, 2_500_000, now)).toMatchObject({ progressPct: 25, remainingMinor: 7_500_000, status: 'active' });
  });
  it('clamps negative net worth to zero progress but retains the true distance', () => {
    expect(objectiveView(annual, -2_000_000, now)).toMatchObject({ progressPct: 0, remainingMinor: 12_000_000 });
  });
  it('completes at the exact target, not one cent before', () => {
    expect(canCompleteObjective(annual, 9_999_999, now)).toBe(false);
    expect(canCompleteObjective(annual, 10_000_000, now)).toBe(true);
    expect(objectiveView(annual, 15_000_000, now).progressPct).toBe(100);
  });
  it('never marks future or expired yearly goals from current net worth', () => {
    expect(canCompleteObjective(annual, 20_000_000, new Date('2025-12-31T23:59:59Z'))).toBe(false);
    expect(canCompleteObjective(annual, 20_000_000, new Date('2026-01-01T00:00:00Z'))).toBe(true);
    expect(canCompleteObjective(annual, 20_000_000, new Date('2026-12-31T23:59:59Z'))).toBe(true);
    expect(canCompleteObjective(annual, 20_000_000, new Date('2027-01-01T00:00:00Z'))).toBe(false);
    expect(objectiveView(annual, 20_000_000, new Date('2027-01-01'))).toMatchObject({ status: 'expired', progressPct: null, currentValueMinor: null });
    expect(objectiveView({ ...annual, year: 2027 }, 5_000_000, now).status).toBe('upcoming');
  });
  it('gives lifetime goals no yearly deadline', () => {
    expect(canCompleteObjective({ ...annual, scope: 'lifetime', year: null }, 10_000_000, new Date('2050-01-01'))).toBe(true);
  });
  it('keeps completion after a market decline or unavailable valuation', () => {
    const complete = { ...annual, completedAt: now, completedNetWorthMinor: 11_000_000 };
    expect(objectiveView(complete, 5_000_000, now)).toMatchObject({ status: 'completed', progressPct: 100, remainingMinor: 0, completedValueMinor: 11_000_000 });
    expect(objectiveView(complete, null, now).status).toBe('completed');
    expect(canCompleteObjective(complete, 15_000_000, now)).toBe(false);
  });
  it('does not treat failed valuations as zero or mark goals from nonfinite numbers', () => {
    expect(objectiveView(annual, null, now).progressPct).toBeNull();
    expect(canCompleteObjective(annual, null, now)).toBe(false);
    expect(canCompleteObjective(annual, Infinity, now)).toBe(false);
    expect(canCompleteObjective(annual, NaN, now)).toBe(false);
  });
});

describe('objective validation', () => {
  const input = { name: 'Target', scope: 'yearly', year: 2026, targetMinor: 10000 };
  it('requires the correct year/scope pairing and a positive amount', () => {
    for (const invalid of [{ scope: 'lifetime' }, { year: null }, { year: 1999 }, { year: 2026.5 }, { targetMinor: 0 }, { targetMinor: -1 }, { targetMinor: 1.5 }, { targetMinor: Infinity }, { targetMinor: 100_000_000_000_001 }, { name: ' ' }, { id: 'invalid' }]) {
      expect(objectiveInputSchema.safeParse({ ...input, ...invalid }).success).toBe(false);
    }
    expect(objectiveInputSchema.safeParse({ ...input, scope: 'lifetime', year: null }).success).toBe(true);
  });
});

describe('goal types and debt reduction', () => {
  const debt: ObjectiveRecord = { ...annual, metric: 'debt', startingValueMinor: 1_000_000, targetMinor: 200_000 };
  it('tracks reduction from a fixed starting balance to a nonzero target', () => {
    expect(objectiveView(debt, 600_000, now)).toMatchObject({ progressPct: 50, remainingMinor: 400_000 });
    expect(canCompleteObjective(debt, 200_001, now)).toBe(false);
    expect(canCompleteObjective(debt, 200_000, now)).toBe(true);
    expect(canCompleteObjective(debt, 100_000, now)).toBe(true);
    expect(objectiveView(debt, 1_200_000, now).progressPct).toBe(0);
  });
  it('supports debt-free goals without dividing by zero', () => {
    const zero = { ...debt, targetMinor: 0 };
    expect(objectiveView(zero, 500_000, now).progressPct).toBe(50);
    expect(canCompleteObjective(zero, 1, now)).toBe(false);
    expect(canCompleteObjective(zero, 0, now)).toBe(true);
    expect(objectiveView({ ...zero, startingValueMinor: 0 }, 0, now).progressPct).toBe(100);
    expect(objectiveView({ ...zero, startingValueMinor: null }, 0, now).progressPct).toBeNull();
  });
  it('rejects invalid debt balances and respects yearly eligibility', () => {
    expect(canCompleteObjective(debt, -1, now)).toBe(false);
    expect(canCompleteObjective(debt, null, now)).toBe(false);
    expect(canCompleteObjective({ ...debt, year: 2027 }, 0, now)).toBe(false);
    expect(objectiveView(debt, -1, now).progressPct).toBeNull();
  });
  it('validates all types and permits zero only for debt', () => {
    for (const metric of ['netWorth', 'portfolio', 'cash', 'debt']) {
      const input = { metric, name: 'Goal', scope: 'lifetime', year: null, targetMinor: 100 };
      expect(objectiveInputSchema.safeParse(input).success).toBe(true);
      expect(objectiveInputSchema.safeParse({ ...input, targetMinor: 0 }).success).toBe(metric === 'debt');
    }
    expect(objectiveInputSchema.safeParse({ metric: 'other', name: 'Goal', scope: 'lifetime', year: null, targetMinor: 100 }).success).toBe(false);
  });
});
