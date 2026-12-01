import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { projectionScenarios } from "@/lib/db/schema";
import { freedomPlanSchema, type FreedomScenario } from "@/lib/freedom-date";

const savedPlanSchema = z.object({
  kind: z.literal("freedom-date-v1"),
  currency: z.string().regex(/^[A-Z]{3}$/),
  plan: freedomPlanSchema,
});
const kindFilter = sql`${projectionScenarios.extra}->>'kind' = 'freedom-date-v1'`;

export async function listFreedomScenarios(): Promise<FreedomScenario[]> {
  const rows = await db
    .select()
    .from(projectionScenarios)
    .where(kindFilter)
    .orderBy(projectionScenarios.createdAt);
  return rows.flatMap((row) => {
    const parsed = savedPlanSchema.safeParse(row.extra);
    return parsed.success
      ? [
          {
            id: row.id,
            name: row.name,
            currency: parsed.data.currency,
            plan: parsed.data.plan,
          },
        ]
      : [];
  });
}

export async function saveFreedomScenario(
  input: Omit<FreedomScenario, "id">,
): Promise<{ id: string }> {
  const name = z.string().trim().min(1).max(100).parse(input.name);
  const extra = savedPlanSchema.parse({
    kind: "freedom-date-v1",
    currency: input.currency,
    plan: input.plan,
  });
  const [row] = await db
    .insert(projectionScenarios)
    .values({
      name,
      annualReturnPct: String(extra.plan.annualReturnPct),
      monthlyContributionMinor: extra.plan.monthlyContributionMinor,
      horizonYears: extra.plan.endAge - extra.plan.currentAge,
      extra,
    })
    .returning({ id: projectionScenarios.id });
  return { id: row.id };
}

export async function deleteFreedomScenario(id: string): Promise<void> {
  z.string().uuid().parse(id);
  await db
    .delete(projectionScenarios)
    .where(and(eq(projectionScenarios.id, id), kindFilter));
}
