/** Requires a NEW disposable database named debttest; never loads .env.
 * DATABASE_URL=postgres://debttest:debttest@127.0.0.1:55439/debttest pnpm exec tsx tests/integration/debt-payments.ts
 */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  assert.equal(url.pathname, '/debttest', 'Use a fresh disposable debttest database');
  const client = postgres(url.toString());
  const temp = await mkdtemp(join(tmpdir(), 'finance-debt-migration-'));
  try {
    await mkdir(join(temp, 'meta'));
    const journal = JSON.parse(await readFile('drizzle/meta/_journal.json', 'utf8'));
    const oldEntries = journal.entries.filter((e: { idx: number }) => e.idx < 4);
    await writeFile(join(temp, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: oldEntries }));
    for (const entry of oldEntries) await copyFile(`drizzle/${entry.tag}.sql`, join(temp, `${entry.tag}.sql`));
    await migrate(drizzle(client), { migrationsFolder: temp });
    const today = new Date().toISOString().slice(0, 10);
    const past = new Date(`${today}T00:00:00Z`);
    past.setUTCDate(1); past.setUTCMonth(past.getUTCMonth() - 2);
    const [legacy] = await client`insert into debts (name, monthly_payment_minor, taeg, months_total, start_date, currency)
      values ('Legacy migration fixture', 30000, 8, 12, ${past.toISOString().slice(0, 10)}, 'EUR') returning id`;
    await migrate(drizzle(client), { migrationsFolder: 'drizzle' });
    await migrate(drizzle(client), { migrationsFolder: 'drizzle' });
    const [upgraded] = await client`select * from debts where id = ${legacy.id}`;
    assert.equal(Number(upgraded.opening_paid_minor), 60000, 'Two months of existing progress are preserved exactly once');
    assert.equal(upgraded.payment_tracking_start_date, today);

    const { listDebts, upsertDebt, deleteDebt } = await import('../../lib/server/debt');
    const { upsertTransaction, listTransactions, deleteTransaction, setTransactionPersonal } = await import('../../lib/server/transactions');
    const { setTransactionCategory } = await import('../../lib/server/categorize');
    const { importTransactions } = await import('../../lib/server/ingestion');
    const { getOverview, getSpendByCategory } = await import('../../lib/server/analytics');
    const payment = { txnDate: today, description: 'Loan payment', amountMinor: 30000, type: 'debit' as const, isPersonal: true, currency: 'EUR' };
    const legacyPayment = await upsertTransaction({ ...payment, debtId: legacy.id });
    const legacyView = (await listDebts()).find(d => d.id === legacy.id)!;
    assert.equal(legacyView.remainingMinor, 270000);
    assert.equal(legacyView.monthsRemaining, 9);
    await deleteTransaction(legacyPayment.id);
    await deleteDebt(legacy.id);

    const d1 = await upsertDebt({ name: 'Car fixture', monthlyPaymentMinor: 30000, taeg: 8, monthsTotal: 12, currency: 'EUR' });
    const d2 = await upsertDebt({ name: 'Second fixture', monthlyPaymentMinor: 10000, taeg: 0, monthsTotal: 10, currency: 'EUR' });
    const debt = async (id: string) => (await listDebts()).find(d => d.id === id)!;
    const before = await getOverview();
    const p1 = await upsertTransaction({ ...payment, debtId: d1.id });
    assert.equal((await debt(d1.id)).remainingMinor, 330000);
    assert.equal((await debt(d1.id)).monthsRemaining, 11);
    const listed = (await listTransactions()).rows.find(t => t.id === p1.id)!;
    assert.equal(listed.categoryName, 'Debt');
    assert.equal(listed.categoryLocked, true);
    assert.equal(listed.debtName, 'Car fixture');
    const after = await getOverview();
    assert.equal(after.totalDebtMinor, before.totalDebtMinor - 30000);
    assert.equal(after.monthSpendMinor, before.monthSpendMinor + 30000);
    assert.equal((await getSpendByCategory({ from: today, to: today })).find(c => c.name === 'Debt')!.amountMinor, 30000);

    const partial = await upsertTransaction({ ...payment, debtId: d1.id, amountMinor: 15000 });
    assert.equal((await debt(d1.id)).monthsRemaining, 11);
    await upsertTransaction({ ...payment, id: p1.id, debtId: d1.id, amountMinor: 60000 });
    await upsertTransaction({ ...payment, id: p1.id, debtId: d1.id, amountMinor: 60000 });
    assert.equal((await debt(d1.id)).remainingMinor, 285000, 'Resaving does not create another payment');
    assert.equal((await debt(d1.id)).monthsRemaining, 10);
    await assert.rejects(setTransactionCategory(p1.id, null), /Unlink/);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d1.id, type: 'credit' }), /expense/);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d1.id, currency: 'USD' }), /EUR/);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d1.id, txnDate: '2000-01-01' }), /opening progress/);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d1.id, txnDate: '2099-01-01' }), /already made/);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d1.id, amountMinor: 9999999 }), /exceeds/);
    await assert.rejects(upsertDebt({ id: d1.id, name: 'Too small', monthlyPaymentMinor: 100, taeg: 8, monthsTotal: 1, currency: 'EUR' }), /lower than/);
    await upsertDebt({ id: d1.id, name: 'Renamed fixture', monthlyPaymentMinor: 30000, taeg: 8, monthsTotal: 12, currency: 'EUR', startDate: today });
    assert.equal((await debt(d1.id)).remainingMinor, 285000, 'Editing a debt preserves payments');
    await upsertTransaction({ ...payment, id: p1.id, debtId: d2.id, amountMinor: 60000 });
    assert.equal((await debt(d1.id)).remainingMinor, 345000);
    assert.equal((await debt(d2.id)).remainingMinor, 40000);
    await upsertTransaction({ ...payment, id: p1.id, debtId: null, amountMinor: 60000, categoryId: listed.categoryId });
    assert.equal((await debt(d2.id)).remainingMinor, 100000);
    await deleteTransaction(partial.id);
    assert.equal((await debt(d1.id)).remainingMinor, 360000);
    await deleteTransaction(p1.id);

    // Re-import an edited CSV payment: retain its correction, link and forced category.
    const csv = [{ date: today, description: 'Imported loan payment', amount: '-300', currency: 'EUR' }];
    const mapping = { date: 'date', description: 'description', amount: 'amount', currency: 'currency' };
    assert.equal((await importTransactions(csv, mapping, 'test.csv')).added, 1);
    const imported = (await listTransactions()).rows.find(t => t.description === 'Imported loan payment')!;
    await upsertTransaction({ ...payment, id: imported.id, description: imported.description, debtId: d1.id, amountMinor: 20000 });
    const reimport = await importTransactions(csv, mapping, 'test.csv');
    assert.equal(reimport.updated, 1, JSON.stringify(reimport));
    const retained = (await listTransactions()).rows.find(t => t.id === imported.id)!;
    assert.equal(retained.amountMinor, 20000);
    assert.equal(retained.debtId, d1.id);
    assert.equal(retained.categoryName, 'Debt');
    await setTransactionPersonal(imported.id, false);
    assert.equal((await debt(d1.id)).linkedPaidMinor, 20000, 'Family flag does not undo a real payment');
    await deleteTransaction(imported.id);

    // Two concurrent payments cannot both spend the same remaining balance.
    const race = await Promise.allSettled([
      upsertTransaction({ ...payment, debtId: d2.id, amountMinor: 60000 }),
      upsertTransaction({ ...payment, debtId: d2.id, amountMinor: 60000 }),
    ]);
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await debt(d2.id)).remainingMinor, 40000);
    const final = await upsertTransaction({ ...payment, debtId: d2.id, amountMinor: 40000 });
    assert.equal((await debt(d2.id)).monthsRemaining, 0);
    assert.equal((await debt(d2.id)).completionPct, 1);
    await assert.rejects(upsertTransaction({ ...payment, debtId: d2.id, amountMinor: 1 }), /exceeds/);
    await deleteTransaction(final.id);
    assert.equal((await debt(d2.id)).monthsRemaining, 4);
    const winner = race.find(r => r.status === 'fulfilled');
    assert.ok(winner?.status === 'fulfilled');
    await deleteDebt(d2.id);
    const detached = (await listTransactions()).rows.find(t => t.id === winner.value.id)!;
    assert.equal(detached.debtId, null);
    assert.equal(detached.categoryName, 'Debt');
    await deleteTransaction(winner.value.id);
    await deleteDebt(d1.id);
    console.log('PASS: migration preserves progress; category, balance, months, edits, moves, unlinking, deletion, CSV re-import and concurrent-payment checks');
  } finally {
    await rm(temp, { recursive: true, force: true });
    await client.end();
  }
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
