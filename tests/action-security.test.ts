import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ verify: vi.fn(), operation: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'session' }) }) }));
vi.mock('@/lib/auth', () => ({ SESSION_COOKIE: 'fd_session', verifySessionToken: mocks.verify }));
vi.mock('@/lib/server/cash', () => ({ listCashAccounts: mocks.operation, upsertCashAccount: mocks.operation, deleteCashAccount: mocks.operation }));
vi.mock('@/lib/server/settings', () => ({ getSettings: mocks.operation, updateSettings: mocks.operation }));
vi.mock('@/lib/server/ingestion', () => ({ importTransactions: mocks.operation, importStocks: mocks.operation }));
vi.mock('@/lib/server/portfolio', () => ({ getPortfolio: mocks.operation }));
vi.mock('@/lib/server/holdings', () => ({ upsertHolding: mocks.operation, deleteHolding: mocks.operation }));
vi.mock('@/lib/market', () => ({ refreshPrices: mocks.operation }));
vi.mock('@/lib/server/projection', () => ({ computeProjection: mocks.operation, listScenarios: mocks.operation, saveScenario: mocks.operation, deleteScenario: mocks.operation }));
vi.mock('@/lib/server/analytics', () => ({ getOverview: mocks.operation, getSpendByCategory: mocks.operation, getSpendTrend: mocks.operation, getTopMerchants: mocks.operation, listTransactionMonths: mocks.operation }));
import * as cash from '@/app/actions/cash';
import * as settings from '@/app/actions/settings';
import * as ingestion from '@/app/actions/import';
import * as portfolio from '@/app/actions/portfolio';
import * as projection from '@/app/actions/projections';
import * as analytics from '@/app/actions/analytics';

beforeEach(() => { vi.resetAllMocks(); mocks.verify.mockResolvedValue(false); });
describe('protected action boundaries', () => {
  const actions = Object.entries({ ...cash, ...settings, ...ingestion, ...portfolio, ...projection, ...analytics });
  it.each(actions)('%s rejects an anonymous caller before any financial operation', async (_name, action) => {
    await expect((action as (...args: never[]) => Promise<unknown>)()).rejects.toThrow('Please sign in');
    expect(mocks.operation).not.toHaveBeenCalled();
  });
  it('allows a verified session through the shared guard', async () => {
    mocks.verify.mockResolvedValue(true); mocks.operation.mockResolvedValue([{ id: 'cash-id' }]);
    expect(await cash.listCashAccounts()).toEqual([{ id: 'cash-id' }]);
    expect(mocks.verify).toHaveBeenCalledWith('session');
    expect(mocks.operation).toHaveBeenCalledOnce();
  });
});
