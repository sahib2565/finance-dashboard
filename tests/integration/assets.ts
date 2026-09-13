/** Run after migrating a disposable database:
 * DATABASE_URL=postgres://assetstest:assetstest@127.0.0.1:55439/assetstest pnpm exec tsx tests/integration/assets.ts
 * Deliberately refuses the application's finance database. Never loads .env.
 */
import assert from 'node:assert/strict';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  assert.equal(url.pathname, '/assetstest', 'Use the disposable assetstest database');
  const { upsertAsset, listAssets, getAssetsSummary, deleteAsset } = await import('../../lib/server/assets');
  const { getOverview } = await import('../../lib/server/analytics');
  const before = await getOverview();
  const input = { name: 'Assets integration fixture', valueMinor: 1_000_000, currency: 'EUR', annualChangePct: -10, valuationDate: new Date().toISOString().slice(0, 10), notes: 'Disposable fixture' };
  const { id } = await upsertAsset(input);
  try {
    assert.ok((await listAssets()).some(a => a.id === id && a.notes === input.notes));
    const first = await getAssetsSummary();
    assert.equal(first.totalValueMinor - before.assetsValueMinor, 1_000_000);
    const item = first.assets.find(a => a.id === id)!;
    assert.equal(item.nextYearValueMinor, 900_000);
    const after = await getOverview();
    assert.equal(after.netWorthMinor - before.netWorthMinor, 1_000_000);
    assert.equal(after.monthSpendMinor, before.monthSpendMinor);
    assert.equal(after.portfolioValueMinor, before.portfolioValueMinor);
    await upsertAsset({ ...input, id, valueMinor: 2_000_000, annualChangePct: 5, name: 'Updated fixture' });
    const changed = (await listAssets()).find(a => a.id === id)!;
    assert.equal(changed.name, 'Updated fixture');
    assert.equal(changed.valueMinor, 2_000_000);
    assert.equal(changed.annualChangePct, 5);
    assert.equal((await getOverview()).netWorthMinor - before.netWorthMinor, 2_000_000);
    await assert.rejects(upsertAsset({ ...input, id, valueMinor: -1 }));
    assert.equal((await listAssets()).find(a => a.id === id)!.valueMinor, 2_000_000);
  } finally {
    await deleteAsset(id);
  }
  assert.equal((await getOverview()).netWorthMinor, before.netWorthMinor);
  assert.ok(!(await listAssets()).some(a => a.id === id));
  await assert.rejects(upsertAsset({ ...input, id }), /no longer exists/);
  console.log('PASS: Assets persistence, updates, validation, deletion, and net-worth integration');
}

main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
