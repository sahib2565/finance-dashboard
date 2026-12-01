"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/server/session";
import * as service from "@/lib/server/freedom-date";
import type { FreedomScenario } from "@/lib/freedom-date";

export async function listFreedomScenarios(): Promise<FreedomScenario[]> {
  await requireSession();
  return service.listFreedomScenarios();
}

export async function saveFreedomScenario(
  input: Omit<FreedomScenario, "id">,
): Promise<{ id: string }> {
  await requireSession();
  const result = await service.saveFreedomScenario(input);
  revalidatePath("/projections");
  return result;
}

export async function deleteFreedomScenario(id: string): Promise<void> {
  await requireSession();
  await service.deleteFreedomScenario(id);
  revalidatePath("/projections");
}
