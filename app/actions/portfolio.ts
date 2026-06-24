'use server';
/**
 * Portfolio actions (TASK_BOARD T3.5 valuation + T3.4 on-demand refresh).
 */
import { refreshPrices as refreshPricesImpl } from '@/lib/market';
import { getPortfolio as getPortfolioImpl } from '@/lib/server/portfolio';
import type { PortfolioSummary } from '@/lib/types';

export async function getPortfolio(): Promise<PortfolioSummary> {
  return getPortfolioImpl();
}

export async function refreshPrices(): Promise<{ updated: number; asOf: string | null }> {
  return refreshPricesImpl();
}
