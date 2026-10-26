// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TransactionsTable, type TransactionsTableProps } from '@/app/(dashboard)/transactions/TransactionsTable';

const mocks = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => mocks,
  usePathname: () => '/transactions',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/actions/transactions', () => ({ setTransactionCategory: vi.fn(), setTransactionPersonal: vi.fn() }));
vi.mock('@/app/(dashboard)/transactions/TransactionDialog', () => ({ TransactionDialog: () => null }));

const props: TransactionsTableProps = {
  rows: [], categories: [], debts: [], total: 29, page: 1, pageSize: 25, currency: 'EUR', initialSearch: '',
  totals: [
    { currency: 'EUR', incomeMinor: 6000, spendingMinor: 2600, netMinor: 3400 },
    { currency: 'USD', incomeMinor: 1000, spendingMinor: 400, netMinor: 600 },
  ],
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('transaction search totals', () => {
  it('does not show totals when typing an unsubmitted search', () => {
    render(React.createElement(TransactionsTable, props));
    fireEvent.change(screen.getByPlaceholderText('Search description…'), { target: { value: 'coffee' } });
    expect(screen.queryByRole('region', { name: 'Search totals' })).toBeNull();
  });

  it('uses the server totals for every matching transaction and keeps currencies separate', () => {
    render(React.createElement(TransactionsTable, { ...props, initialSearch: 'coffee' }));
    const summary = within(screen.getByRole('region', { name: 'Search totals' }));
    expect(summary.getByText('All 29 matching transactions for “coffee”')).toBeTruthy();
    const eur = within(summary.getByText('EUR').parentElement!);
    expect(eur.getByText('Income')).toBeTruthy();
    expect(eur.getByText('€60.00')).toBeTruthy();
    expect(eur.getByText('Spending')).toBeTruthy();
    expect(eur.getByText('€26.00')).toBeTruthy();
    expect(eur.getByText('Net')).toBeTruthy();
    expect(eur.getByText('+€34.00')).toBeTruthy();
    const usd = within(summary.getByText('USD').parentElement!);
    expect(usd.getByText('$10.00')).toBeTruthy();
    expect(usd.getByText('$4.00')).toBeTruthy();
    expect(usd.getByText('+$6.00')).toBeTruthy();
  });

  it('retains the applied search summary while editing and until new results arrive', () => {
    const view = render(React.createElement(TransactionsTable, { ...props, initialSearch: 'coffee' }));
    fireEvent.change(screen.getByPlaceholderText('Search description…'), { target: { value: '' } });
    expect(screen.getByText('All 29 matching transactions for “coffee”')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search description…'), { target: { value: 'rent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(mocks.push).toHaveBeenCalledWith('/transactions?search=rent&page=1');
    expect(screen.getByText('All 29 matching transactions for “coffee”')).toBeTruthy();
    view.rerender(React.createElement(TransactionsTable, { ...props, initialSearch: 'rent', total: 0, totals: [] }));
    expect(screen.getByText('All 0 matching transactions for “rent”')).toBeTruthy();
    expect(screen.getByText('No matching transactions.')).toBeTruthy();
    expect(screen.queryByText('+€34.00')).toBeNull();
    view.rerender(React.createElement(TransactionsTable, props));
    expect(screen.queryByRole('region', { name: 'Search totals' })).toBeNull();
  });

  it('formats negative and zero net amounts with appropriate colors', () => {
    render(React.createElement(TransactionsTable, { ...props, initialSearch: 'coffee', totals: [
      { currency: 'EUR', incomeMinor: 100, spendingMinor: 350, netMinor: -250 },
      { currency: 'USD', incomeMinor: 100, spendingMinor: 100, netMinor: 0 },
    ] }));
    expect(screen.getByText('-€2.50').classList.contains('text-negative')).toBe(true);
    const zero = screen.getByText('$0.00');
    expect(zero.classList.contains('text-negative')).toBe(false);
    expect(zero.classList.contains('text-positive')).toBe(false);
  });
});
