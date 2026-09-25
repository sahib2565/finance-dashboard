'use server';

import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/server/session';
import { ObjectiveError } from '@/lib/objectives';
import * as objectives from '@/lib/server/objectives';
import type { ObjectiveInput } from '@/lib/types';

export async function upsertObjective(input: ObjectiveInput): Promise<{ id: string } | { error: string }> {
  await requireSession();
  try {
    const result = await objectives.upsertObjective(input);
    revalidatePath('/');
    return result;
  } catch (error) {
    if (error instanceof ObjectiveError) return { error: error.message };
    throw error;
  }
}

export async function deleteObjective(id: string): Promise<void> {
  await requireSession();
  await objectives.deleteObjective(id);
  revalidatePath('/');
}
