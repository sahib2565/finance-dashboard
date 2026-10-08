/** Run with DATABASE_URL pointing to an empty, migrated disposable objectivestest DB.
 * No .env loading; explicitly refuses the application's database.
 */
import assert from 'node:assert/strict';

async function main() {
  assert.equal(new URL(process.env.DATABASE_URL ?? '').pathname, '/objectivestest');
  const { upsertObjective, deleteObjective, getObjectiveSection } = await import('../../lib/server/objectives');
  const { updateSettings } = await import('../../lib/server/settings');
  const { upsertCashAccount, deleteCashAccount } = await import('../../lib/server/cash');
  const { getOverview } = await import('../../lib/server/analytics');
  const year = new Date().getUTCFullYear();
  const ids: string[] = [];
  const create = async (name: string, scope: 'yearly' | 'lifetime', targetMinor: number, selectedYear: number | null) => {
    const result = await upsertObjective({ metric: 'netWorth', name, scope, targetMinor, year: selectedYear });
    ids.push(result.id);
    return result.id;
  };
  const observe = (netWorthMinor: number) => getObjectiveSection({ netWorthMinor, cashMinor: 0, portfolioValueMinor: 0, totalDebtMinor: 0, currency: 'EUR' }, 'EUR');
  const cash = await upsertCashAccount({ name: 'Isolated verification', balanceMinor: 50_000, currency: 'EUR' });
  const originalFetch = globalThis.fetch;
  try {
    const typed = async (metric: 'cash' | 'portfolio' | 'debt', targetMinor: number, goalYear: number | null = null) => {
      const result = await upsertObjective({ metric, name: `${metric} fixture`, scope: goalYear === null ? 'lifetime' : 'yearly', year: goalYear, targetMinor });
      ids.push(result.id);
      return result.id;
    };
    const cashGoal = await typed('cash', 100_000);
    const portfolioGoal = await typed('portfolio', 100_000);
    const debtGoal = await typed('debt', 0);
    const futureDebt = await typed('debt', 0, year + 1);
    const snapshot = { currency: 'EUR', netWorthMinor: 900_000, cashMinor: 40_000, portfolioValueMinor: 80_000, totalDebtMinor: 20_000 };
    let typedData = await getObjectiveSection(snapshot, 'EUR');
    const find = (id: string) => typedData.objectives.find(g => g.id === id)!;
    assert.equal(find(cashGoal).progressPct, 40);
    assert.equal(find(portfolioGoal).progressPct, 80);
    assert.equal(find(debtGoal).startingValueMinor, 20_000);
    assert.equal(find(debtGoal).progressPct, 0);
    assert.equal(find(futureDebt).startingValueMinor, null);
    typedData = await getObjectiveSection({ ...snapshot, totalDebtMinor: 10_000 }, 'EUR');
    assert.equal(find(debtGoal).progressPct, 50);
    assert.equal(find(debtGoal).remainingMinor, 10_000);
    await upsertObjective({ id: debtGoal, metric: 'debt', name: 'Renamed debt goal', scope: 'lifetime', year: null, targetMinor: 0 });
    typedData = await getObjectiveSection({ ...snapshot, totalDebtMinor: 5_000 }, 'EUR');
    assert.equal(find(debtGoal).startingValueMinor, 20_000);
    assert.equal(find(debtGoal).progressPct, 75);
    await upsertObjective({ id: cashGoal, metric: 'debt', name: 'Changed type', scope: 'lifetime', year: null, targetMinor: 1_000 });
    typedData = await getObjectiveSection({ ...snapshot, totalDebtMinor: 5_000 }, 'EUR');
    assert.equal(find(cashGoal).startingValueMinor, 5_000);
    await upsertObjective({ id: cashGoal, metric: 'debt', name: 'Changed target', scope: 'lifetime', year: null, targetMinor: 2_000 });
    typedData = await getObjectiveSection({ ...snapshot, totalDebtMinor: 4_000 }, 'EUR');
    assert.equal(find(cashGoal).startingValueMinor, 4_000);
    typedData = await getObjectiveSection({ ...snapshot, totalDebtMinor: 0, portfolioValueMinor: 100_000 }, 'EUR');
    assert.equal(find(debtGoal).status, 'completed');
    assert.equal(find(debtGoal).completedValueMinor, 0);
    assert.equal(find(portfolioGoal).status, 'completed');
    await assert.rejects(upsertObjective({ id: debtGoal, metric: 'cash', name: 'Invalid switch', scope: 'lifetime', year: null, targetMinor: 100 }), /Completed targets/);
    typedData = await getObjectiveSection(snapshot, 'EUR');
    assert.equal(find(debtGoal).status, 'completed');
    assert.equal(find(debtGoal).completedValueMinor, 0);
    for (const id of [cashGoal, portfolioGoal, debtGoal, futureDebt]) await deleteObjective(id);
    const active = await create('Yearly fixture', 'yearly', 100_000, year);
    const lifetime = await create('Lifetime fixture', 'lifetime', 200_000, null);
    const future = await create('Future fixture', 'yearly', 100, year + 1);
    const past = await create('Past fixture', 'yearly', 100, year - 1);
    let data = await getObjectiveSection(await getOverview(), 'EUR');
    assert.equal(data.objectives.find(g => g.id === active)?.progressPct, 50);
    assert.equal(data.objectives.find(g => g.id === future)?.status, 'upcoming');
    assert.equal(data.objectives.find(g => g.id === past)?.currentValueMinor, null);
    data = await observe(100_000);
    const completion = data.objectives.find(g => g.id === active)!;
    assert.equal(completion.status, 'completed');
    assert.equal(completion.completedValueMinor, 100_000);
    await Promise.all([observe(300_000), observe(400_000)]);
    data = await observe(0);
    assert.equal(data.objectives.find(g => g.id === active)?.completedAt, completion.completedAt);
    assert.equal(data.objectives.find(g => g.id === active)?.completedValueMinor, 100_000);
    assert.equal(data.objectives.find(g => g.id === lifetime)?.status, 'completed');
    assert.equal(data.objectives.find(g => g.id === future)?.completedAt, null);
    assert.equal(data.objectives.find(g => g.id === past)?.completedAt, null);
    const unavailable = await getObjectiveSection(null, 'EUR');
    assert.equal(unavailable.valuationAvailable, false);
    assert.equal(unavailable.objectives.find(g => g.id === active)?.progressPct, 100);
    await assert.rejects(upsertObjective({ metric: 'netWorth', id: active, name: 'Changed', scope: 'yearly', year, targetMinor: 110_000 }), /Completed targets/);
    await upsertObjective({ metric: 'netWorth', id: active, name: 'Renamed milestone', scope: 'yearly', year, targetMinor: 100_000 });
    const currencyGoal = await create('Stable currency', 'lifetime', 100_000, null);
    await upsertObjective({ metric: 'netWorth', id: currencyGoal, name: 'Edited target', scope: 'lifetime', year: null, targetMinor: 150_000 });
    await updateSettings({ baseCurrency: 'USD' });
    globalThis.fetch = async () => new Response(JSON.stringify({ base: 'EUR', date: new Date().toISOString().slice(0, 10), rates: { USD: 2 } }));
    data = await getObjectiveSection({ netWorthMinor: 200_000, cashMinor: 0, portfolioValueMinor: 0, totalDebtMinor: 0, currency: 'USD' }, 'USD');
    const preserved = data.objectives.find(g => g.id === currencyGoal)!;
    assert.equal(preserved.currency, 'EUR');
    assert.equal(preserved.currentValueMinor, 100_000);
    assert.equal(preserved.status, 'active');
    assert.equal(preserved.remainingMinor, 50_000);
    await updateSettings({ baseCurrency: 'GBP' });
    const failedFx = await create('Missing FX', 'lifetime', 100, null);
    globalThis.fetch = async () => { throw new Error('Simulated FX outage'); };
    data = await observe(200_000);
    assert.equal(data.valuationAvailable, false);
    assert.equal(data.objectives.find(g => g.id === failedFx)?.completedAt, null);
    assert.equal(data.objectives.find(g => g.id === failedFx)?.progressPct, null);
    assert.equal(data.objectives.find(g => g.id === currencyGoal)?.status, 'completed');
    await deleteObjective(currencyGoal);
    await assert.rejects(upsertObjective({ metric: 'netWorth', id: currencyGoal, name: 'Deleted', scope: 'lifetime', year: null, targetMinor: 100 }), /no longer exists/);
    assert.ok(!(await observe(200_000)).objectives.some(g => g.id === currencyGoal));
    console.log('PASS: objective CRUD, real net worth, calendar eligibility, persistent/concurrent completion, currency conversion and FX failure');
  } finally {
    globalThis.fetch = originalFetch;
    for (const id of ids) await deleteObjective(id);
    await deleteCashAccount(cash.id);
    await updateSettings({ baseCurrency: 'EUR' });
  }
}

main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
