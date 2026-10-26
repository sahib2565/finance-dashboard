/** Uses only a fresh disposable transactionstest database; never loads .env.
 * DATABASE_URL=postgres://transactionstest:transactionstest@127.0.0.1:55440/transactionstest pnpm exec tsx tests/integration/transaction-search.ts
 */
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  assert.equal(url.pathname, '/transactionstest', 'Use a fresh disposable transactionstest database');
  const client = postgres(url.toString());
  try {
    const [existing] = await client`select to_regclass('public.transactions') as name`;
    assert.equal(existing.name, null, 'The test database must be fresh');
    await migrate(drizzle(client), { migrationsFolder: 'drizzle' });
    const [{ id: categoryId }] = await client`insert into categories (name) values ('Coffee') returning id`;
    await client`insert into transactions (txn_date, description, amount_minor, currency, type, account, category_id, dedupe_key)
      select '2026-01-01'::date, 'Coffee purchase', 100, 'EUR', 'debit'::txn_type, 'Main', ${categoryId}, 'coffee-' || n
      from generate_series(1, 26) n`;
    await client`insert into transactions (txn_date, description, raw_description, amount_minor, currency, type, account, is_personal, dedupe_key) values
      ('2026-01-02', 'Refund', 'COFFEE refund', 6000, 'EUR', 'credit', 'Other', true, 'refund'),
      ('2026-01-02', 'Coffee US purchase', null, 400, 'USD', 'debit', 'Main', false, 'usd-debit'),
      ('2026-01-02', 'Coffee US refund', null, 1000, 'USD', 'credit', 'Main', true, 'usd-credit'),
      ('2026-01-02', 'Unrelated income', null, 99999, 'EUR', 'credit', 'Main', true, 'unrelated')`;

    const { listTransactions } = await import('../../lib/server/transactions');
    const expectedTotals = [
      { currency: 'EUR', incomeMinor: 6000, spendingMinor: 2600, netMinor: 3400 },
      { currency: 'USD', incomeMinor: 1000, spendingMinor: 400, netMinor: 600 },
    ];
    const first = await listTransactions({ search: 'coffee', pageSize: 25 });
    assert.equal(first.total, 29);
    assert.equal(first.rows.length, 25);
    assert.deepEqual(first.totals, expectedTotals, 'Totals include every match and separate currencies');
    for (const query of [{ page: 2, pageSize: 25 }, { page: 1, pageSize: 1 }, { page: 99, pageSize: 25 }]) {
      const result = await listTransactions({ search: 'coffee', ...query });
      assert.equal(result.total, 29);
      assert.deepEqual(result.totals, expectedTotals, 'Pagination must never change search totals');
    }
    const filtered = await listTransactions({ search: 'coffee', categoryId, from: '2026-01-01', to: '2026-01-01', account: 'Main', type: 'debit' });
    assert.equal(filtered.total, 26);
    assert.deepEqual(filtered.totals, [{ currency: 'EUR', incomeMinor: 0, spendingMinor: 2600, netMinor: -2600 }]);
    const empty = await listTransactions({ search: 'no matches' });
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.rows, []);
    assert.deepEqual(empty.totals, []);
    const unfiltered = await listTransactions();
    assert.equal(unfiltered.total, 30);
    assert.equal(unfiltered.totals[0].incomeMinor, 105999);

    await client`insert into transactions (txn_date, description, amount_minor, currency, type, dedupe_key) values
      ('2026-01-02', 'Large credit', 3000000000, 'EUR', 'credit', 'large-credit'),
      ('2026-01-02', 'Large debit', 4000000000, 'EUR', 'debit', 'large-debit')`;
    assert.deepEqual((await listTransactions({ search: 'Large' })).totals, [
      { currency: 'EUR', incomeMinor: 3000000000, spendingMinor: 4000000000, netMinor: -1000000000 },
    ]);
    console.log('PASS: all-page totals, currencies, income/spending/net, search and other filters, empty results, and bigint amounts');
  } finally {
    await client.end();
  }
}

main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
