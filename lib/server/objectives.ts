import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { netWorthObjectives as objectives } from '@/lib/db/schema';
import { canCompleteObjective, objectiveInputSchema, objectiveView, ObjectiveError } from '@/lib/objectives';
import { getFxRates } from '@/lib/market/fx';
import { convertMinor } from '@/lib/currency';
import { getSettings } from './settings';
import type { ObjectiveInput, ObjectiveSectionData, OverviewSummary } from '@/lib/types';

/** Server-only service: the snapshot is supplied by Overview, never by client input. */
export async function getObjectiveSection(
  snapshot: Pick<OverviewSummary, 'netWorthMinor' | 'currency'> | null,
  baseCurrency: string,
): Promise<ObjectiveSectionData> {
  const now = new Date();
  let rows = await db.select().from(objectives).orderBy(objectives.createdAt, objectives.id);
  const converted = new Map<string, number>();
  let valuationAvailable = snapshot !== null && Number.isSafeInteger(snapshot.netWorthMinor);
  if (snapshot && valuationAvailable) {
    // Goals retain their original currency if the dashboard's base currency changes.
    const currencies = [...new Set(rows.filter(r => !r.completedAt && (r.scope === 'lifetime' || r.year! >= now.getUTCFullYear())).map(r => r.currency))];
    const values = await Promise.allSettled(currencies.map(async currency => {
      const fx = await getFxRates(currency, [snapshot.currency]);
      const value = convertMinor(snapshot.netWorthMinor, snapshot.currency, currency, fx.rates);
      if (!Number.isSafeInteger(value)) throw new Error('Net worth exceeds supported range');
      converted.set(currency, value);
    }));
    if (values.some(value => value.status === 'rejected')) valuationAvailable = false;
    for (const row of rows) {
      const value = converted.get(row.currency) ?? null;
      if (canCompleteObjective(row, value, now)) {
        await db.update(objectives).set({ completedAt: now, completedNetWorthMinor: value, updatedAt: now })
          .where(and(eq(objectives.id, row.id), eq(objectives.version, row.version), isNull(objectives.completedAt)));
      }
    }
    // Reflect concurrent edits/deletions rather than rendering stale target values.
    rows = await db.select().from(objectives).orderBy(objectives.createdAt, objectives.id);
  }
  return {
    objectives: rows.map(row => objectiveView(row, converted.get(row.currency) ?? null, now)),
    currency: baseCurrency, currentYear: now.getUTCFullYear(), valuationAvailable,
  };
}

export async function upsertObjective(input: ObjectiveInput): Promise<{ id: string }> {
  const parsed = objectiveInputSchema.safeParse(input);
  if (!parsed.success) throw new ObjectiveError(parsed.error.issues[0]?.message ?? 'Invalid objective');
  const { id, ...values } = parsed.data;
  if (!id) {
    const { baseCurrency: currency } = await getSettings();
    if (!/^[A-Z]{3}$/.test(currency)) throw new ObjectiveError('Set a valid base currency first');
    const [created] = await db.insert(objectives).values({ ...values, currency }).returning({ id: objectives.id });
    return created;
  }
  return db.transaction(async tx => {
    const [old] = await tx.select().from(objectives).where(eq(objectives.id, id)).for('update');
    if (!old) throw new ObjectiveError('This objective no longer exists');
    if (old.completedAt && (old.targetMinor !== values.targetMinor || old.scope !== values.scope || old.year !== values.year)) {
      throw new ObjectiveError('Completed targets are preserved. Add a new objective for a different target or year.');
    }
    const [updated] = await tx.update(objectives).set({ ...values, updatedAt: new Date(), version: sql`${objectives.version} + 1` })
      .where(eq(objectives.id, id)).returning({ id: objectives.id });
    return updated;
  });
}

export async function deleteObjective(id: string): Promise<void> {
  await db.delete(objectives).where(eq(objectives.id, z.uuid().parse(id)));
}
