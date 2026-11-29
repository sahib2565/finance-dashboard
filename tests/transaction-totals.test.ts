// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { TransactionTotals, TransactionView } from '@/lib/types';

const mocks = vi.hoisted(() => ({ list: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/server/session', () => ({ requireSession: vi.fn() }));
vi.mock('@/app/actions/transactions', () => ({
  listTransactions: mocks.list,
  listCategories: vi.fn().mockResolvedValue([]),
  setTransactionCategory: vi.fn(),
  setTransactionPersonal: vi.fn(),
}));
vi.mock('@/app/actions/settings', () => ({ getSettings: vi.fn().mockResolvedValue({ baseCurrency: 'EUR' }) }));
vi.mock('@/app/actions/debts', () => ({ listDebts: vi.fn().mockResolvedValue([]) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => '/transactions',
  useSearchParams: () => new URLSearchParams('search=coffee'),
}));
vi.mock('@/app/(dashboard)/transactions/TransactionDialog', () => ({ TransactionDialog: () => null }));
import TransactionsPage from '@/app/(dashboard)/transactions/page';

const rows: TransactionView[] = Array.from({ length: 26 }, (_, i) => ({
  id: String(i), txnDate: '2026-01-01', description: `Coffee ${i}`,
  amountMinor: 100, type: 'debit', currency: 'EUR', account: null,
  categoryId: null, categoryName: null, categoryColor: null, categoryLocked: true,
  isPersonal: true, debtId: null, debtName: null,
}));
const totals: TransactionTotals[] = [
  { currency: 'EUR', incomeMinor: 0, spendingMinor: 2600, netMinor: -2600 },
];
const page = (number = 1, search = 'coffee') => TransactionsPage({
  searchParams: Promise.resolve({ page: String(number), search }),
});
const summary = () => screen.getByText('Total (all matches):').closest('tr')!;

beforeEach(() => {
  mocks.push.mockReset();
  mocks.list.mockReset().mockImplementation(async ({ page, pageSize }) => ({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length, totals, page, pageSize,
  }));
});
afterEach(cleanup);

it('shows the full search total on every page and retains the search when navigating', async () => {
  const view = render(await page());
  expect(within(summary()).getByText('−€26.00')).toBeTruthy();
  expect(screen.getByText('Coffee 24')).toBeTruthy();
  expect(screen.queryByText('Coffee 25')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(mocks.push).toHaveBeenCalledWith('/transactions?search=coffee&page=2');

  view.rerender(await page(2));
  expect(screen.getByText('Coffee 25')).toBeTruthy();
  expect(screen.queryByText('Coffee 24')).toBeNull();
  expect(within(summary()).getByText('−€26.00')).toBeTruthy();

  view.rerender(await page(99));
  expect(within(summary()).getByText('−€26.00')).toBeTruthy();
});

it('keeps the summary tied to the submitted search while editing the input', async () => {
  const view = render(await page());
  fireEvent.change(screen.getByPlaceholderText('Search description…'), { target: { value: '' } });
  expect(within(summary()).getByText('−€26.00')).toBeTruthy();

  view.rerender(await page(1, ''));
  fireEvent.change(screen.getByPlaceholderText('Search description…'), { target: { value: 'draft' } });
  expect(screen.queryByText('Total (all matches):')).toBeNull();
});

it('renders separate currency totals without combining their amounts', async () => {
  mocks.list.mockResolvedValue({ rows: [], total: 2, page: 1, pageSize: 25, totals: [
    ...totals, { currency: 'USD', incomeMinor: 1000, spendingMinor: 400, netMinor: 600 },
  ] });
  render(await page());
  expect(within(summary()).getByText('−€26.00')).toBeTruthy();
  expect(within(summary()).getByText('+$6.00')).toBeTruthy();
});

it('shows a formatted zero for a search without matches', async () => {
  mocks.list.mockResolvedValue({ rows: [], total: 0, totals: [], page: 1, pageSize: 25 });
  render(await page());
  expect(within(summary()).getByText('€0.00')).toBeTruthy();
  expect(screen.getByText('No transactions')).toBeTruthy();
});
