/**
 * Settings service (read/update the single settings row — TASK_BOARD T4.5 backend half).
 * Falls back to schema defaults if no row exists yet (seed inserts one).
 */
import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import type { SettingsInput, SettingsView } from '@/lib/types';

const DEFAULTS: SettingsView = {
  baseCurrency: 'EUR',
  defaultReturnPct: 7,
  defaultContributionMinor: 0,
  priceRefreshMinutes: 15,
  theme: 'dark',
};

export async function getSettings(): Promise<SettingsView> {
  const rows = await db.select().from(settings).limit(1);
  const row = rows[0];
  if (!row) return DEFAULTS;
  return {
    baseCurrency: row.baseCurrency,
    defaultReturnPct: Number(row.defaultReturnPct),
    defaultContributionMinor: row.defaultContributionMinor,
    priceRefreshMinutes: row.priceRefreshMinutes,
    theme: row.theme,
  };
}

export async function updateSettings(input: SettingsInput): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.baseCurrency !== undefined) patch.baseCurrency = input.baseCurrency;
  if (input.defaultReturnPct !== undefined) {
    patch.defaultReturnPct = String(input.defaultReturnPct);
  }
  if (input.defaultContributionMinor !== undefined) {
    patch.defaultContributionMinor = input.defaultContributionMinor;
  }
  if (input.priceRefreshMinutes !== undefined) {
    patch.priceRefreshMinutes = input.priceRefreshMinutes;
  }
  if (input.theme !== undefined) patch.theme = input.theme;

  // Update the existing singleton row, or insert one if none exists.
  const existing = await db.select({ id: settings.id }).from(settings).limit(1);
  if (existing[0]) {
    await db.update(settings).set(patch).where(eq(settings.id, existing[0].id));
  } else {
    await db.insert(settings).values(patch);
  }
}
