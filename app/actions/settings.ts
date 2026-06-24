'use server';
/**
 * Settings actions (TASK_BOARD T4.5 backend). Wrappers over lib/server/settings.ts.
 */
import {
  getSettings as getSettingsImpl,
  updateSettings as updateSettingsImpl,
} from '@/lib/server/settings';
import type { SettingsInput, SettingsView } from '@/lib/types';

export async function getSettings(): Promise<SettingsView> {
  return getSettingsImpl();
}

export async function updateSettings(input: SettingsInput): Promise<void> {
  return updateSettingsImpl(input);
}
