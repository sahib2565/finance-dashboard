import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';

const dialect = new PgDialect();

const captured = vi.hoisted(() => ({
  queries: [] as { table: string; sql: string; params: unknown[] }[],
}));

function makeBuilder(result: unknown[] = []) {
  let tableName = '';
  const builder: Record<string, unknown> = {
    from(table: { [key: symbol]: string } & Record<string, unknown>) {
      const nameSym = Object.getOwnPropertySymbols(table).find((s) => s.toString().includes('OriginalName') || s.toString().includes('Name'));
      tableName = nameSym ? String(table[nameSym]) : 'unknown';
      return builder;
    },
    leftJoin() { return builder; },
    where(cond?: SQL) {
      if (cond) {
        const compiled = dialect.sqlToQuery(cond);
        captured.queries.push({ table: tableName, sql: compiled.sql, params: compiled.params });
      } else {
        captured.queries.push({ table: tableName, sql: '', params: [] });
      }
      return builder;
    },
    groupBy() { return builder; },
    orderBy() { return builder; },
    limit() { return builder; },
    then(resolve: (val: unknown) => unknown) {
      return Promise.resolve(result).then(resolve);
    },
  };
  return builder;
}

vi.mock('@/lib/db', () => ({
  db: {
    select: () => makeBuilder([]),
  },
}));
vi.mock('@/lib/server/portfolio', () => ({
  getPortfolio: vi.fn().mockResolvedValue({ currency: 'EUR', totalValueMinor: 0 }),
}));
vi.mock('@/lib/server/debt', () => ({
  listDebts: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/lib/server/cash', () => ({
  cashTotalMinor: vi.fn().mockResolvedValue(0),
}));
vi.mock('@/lib/server/assets', () => ({
  getAssetsSummary: vi.fn().mockResolvedValue({ totalValueMinor: 0 }),
}));

import {
  getOverview,
  getSpendByCategory,
  getSpendTrend,
  getTopMerchants,
  listTransactionMonths,
} from '@/lib/server/analytics';

function assertAllTransactionQueriesRequirePersonal() {
  const txnQueries = captured.queries.filter((q) => q.table === 'transactions');
  expect(txnQueries.length).toBeGreaterThan(0);
  for (const q of txnQueries) {
    expect(q.sql).toMatch(/"transactions"\."is_personal"\s*=\s*\$\d+/);
    const match = q.sql.match(/"transactions"\."is_personal"\s*=\s*\$(\d+)/);
    const paramIndex = Number(match![1]) - 1;
    expect(q.params[paramIndex]).toBe(true);
  }
}

describe('analytics DB queries exclude family transactions everywhere', () => {
  beforeEach(() => {
    captured.queries.length = 0;
  });

  it('getOverview filters is_personal = true for current, prior, and 12-month series', async () => {
    await getOverview();
    const txnQueries = captured.queries.filter((q) => q.table === 'transactions');
    expect(txnQueries).toHaveLength(3);
    assertAllTransactionQueriesRequirePersonal();
  });

  it('listTransactionMonths filters is_personal = true', async () => {
    await listTransactionMonths();
    assertAllTransactionQueriesRequirePersonal();
  });

  it('getSpendByCategory filters is_personal = true', async () => {
    await getSpendByCategory({ from: '2026-01-01', to: '2026-12-31' });
    assertAllTransactionQueriesRequirePersonal();
  });

  it('getSpendTrend filters is_personal = true', async () => {
    await getSpendTrend({ from: '2026-01-01', to: '2026-12-31' });
    assertAllTransactionQueriesRequirePersonal();
  });

  it('getTopMerchants filters is_personal = true', async () => {
    await getTopMerchants({ from: '2026-01-01', to: '2026-12-31' }, 10);
    assertAllTransactionQueriesRequirePersonal();
  });
});
