/** Run against a disposable local database on port 55432 after migrations.
 * DATABASE_URL=postgresql://finance:freedom-test@localhost:55432/finance pnpm exec tsx tests/integration/freedom-date.ts
 * Never loads .env; only creates and removes its own uniquely named fixtures.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { defaultFreedomPlan } from "../../lib/freedom-date";

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  assert.equal(
    url.port,
    "55432",
    "Use the disposable local test database on port 55432",
  );
  assert.equal(
    url.password,
    "freedom-test",
    "Use the disposable test credentials",
  );
  const freedom = await import("../../lib/server/freedom-date");
  const growth = await import("../../lib/server/projection");
  const name = `Freedom integration ${randomUUID()}`;
  const plan = {
    ...defaultFreedomPlan(250_000_000, 100_000, 7),
    currentAge: 36,
    retirementAge: 40,
    monthlySpendingMinor: 1_000_000,
    dividendYieldPct: 1.73,
    crashAtRetirement: true,
    monthlyMortgageMinor: 10_000,
    mortgageEndAge: 55,
    monthlyOtherIncomeMinor: 20_000,
    otherIncomeStartAge: 67,
    otherIncomeInflates: true,
    monthlyHealthcareMinor: 15_000,
  };
  const input = { name, currency: "EUR", plan };
  const saved = await freedom.saveFreedomScenario(input);
  let growthId: string | undefined;
  try {
    assert.deepEqual(
      (await freedom.listFreedomScenarios()).find((row) => row.id === saved.id),
      { id: saved.id, ...input },
    );
    assert.ok(
      !(await growth.listScenarios()).some((row) => row.id === saved.id),
      "Retirement plans must not appear in growth scenarios",
    );
    growthId = (
      await growth.saveScenario({
        name: `${name} growth`,
        currentValueMinor: 1_000_000,
        annualReturnPct: 7,
        monthlyContributionMinor: 10_000,
        horizonYears: 20,
      })
    ).id;
    assert.ok(
      !(await freedom.listFreedomScenarios()).some(
        (row) => row.id === growthId,
      ),
    );
    await freedom.deleteFreedomScenario(growthId);
    assert.ok(
      (await growth.listScenarios()).some((row) => row.id === growthId),
      "Freedom deletion must not delete growth scenarios",
    );
    await assert.rejects(
      freedom.saveFreedomScenario({
        ...input,
        plan: { ...plan, retirementAge: 20 },
      }),
    );
    await assert.rejects(
      freedom.saveFreedomScenario({ ...input, currency: "bad" }),
    );
    await assert.rejects(freedom.saveFreedomScenario({ ...input, name: "" }));
    await assert.rejects(freedom.deleteFreedomScenario("invalid-id"));
  } finally {
    await freedom.deleteFreedomScenario(saved.id);
    if (growthId) await growth.deleteScenario(growthId);
  }
  assert.ok(
    !(await freedom.listFreedomScenarios()).some((row) => row.id === saved.id),
  );
  console.log(
    "PASS: Freedom plan round-trip, currency, validation, deletion, and isolation from growth scenarios",
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
