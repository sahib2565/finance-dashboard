import { beforeEach, expect, it, vi } from 'vitest';
import { DebtPaymentError } from '@/lib/server/debt-ledger';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), save: vi.fn(), remove: vi.fn(), refresh: vi.fn() }));
vi.mock('@/lib/server/session', () => ({ requireSession: mocks.auth }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.refresh }));
vi.mock('@/lib/server/transactions', () => ({ upsertTransaction: mocks.save, deleteTransaction: mocks.remove,
  listCategories: vi.fn(), listTransactions: vi.fn(), setTransactionPersonal: vi.fn() }));
vi.mock('@/lib/server/categorize', () => ({ createRule: vi.fn(), setTransactionCategory: vi.fn() }));
import { upsertTransaction, deleteTransaction } from '@/app/actions/transactions';

const input = { txnDate: '2026-09-13', description: 'Loan', amountMinor: 30000, type: 'debit' as const, isPersonal: true };
beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue(undefined); mocks.save.mockResolvedValue({ id: 'id' }); });

it('requires authentication before modifying the debt ledger', async () => {
  mocks.auth.mockRejectedValue(new Error('Please sign in'));
  await expect(upsertTransaction(input)).rejects.toThrow('sign in');
  await expect(deleteTransaction('id')).rejects.toThrow('sign in');
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});
it('refreshes transactions, debt, spending and Overview after mutations', async () => {
  expect(await upsertTransaction(input)).toEqual({ id: 'id' });
  expect(mocks.refresh.mock.calls).toEqual([['/transactions'], ['/debt'], ['/spending'], ['/']]);
  mocks.refresh.mockClear();
  await deleteTransaction('id');
  expect(mocks.refresh.mock.calls).toEqual([['/transactions'], ['/debt'], ['/spending'], ['/']]);
});
it('returns a useful validation message without refreshing after a rejected payment', async () => {
  mocks.save.mockRejectedValue(new DebtPaymentError('Payment exceeds the amount remaining on this debt'));
  expect(await upsertTransaction(input)).toEqual({ error: 'Payment exceeds the amount remaining on this debt' });
  expect(mocks.refresh).not.toHaveBeenCalled();
});
