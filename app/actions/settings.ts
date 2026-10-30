'use server';
import { requireSession } from '@/lib/server/session';
/**
 * Settings actions (TASK_BOARD T4.5 backend). Wrappers over lib/server/settings.ts.
 */
import {
  getSettings as getSettingsImpl,
  updateSettings as updateSettingsImpl,
} from '@/lib/server/settings';
import type { SettingsInput, SettingsView } from '@/lib/types';

export async function getSettings(): Promise<SettingsView> {
  await requireSession();
  return getSettingsImpl();
}

export async function updateSettings(input: SettingsInput): Promise<void> {
  await requireSession();
  return updateSettingsImpl(input);
}
