'use server';
import { requireSession } from '@/lib/server/session';
/**
 * Portfolio actions (TASK_BOARD T3.5 valuation + T3.4 on-demand refresh) and
 * manual holding mutations.
 */
import { refreshPrices as refreshPricesImpl } from '@/lib/market';
import {
  deleteHolding as deleteHoldingImpl,
  upsertHolding as upsertHoldingImpl,
} from '@/lib/server/holdings';
import { getPortfolio as getPortfolioImpl } from '@/lib/server/portfolio';
import type { HoldingInput, PortfolioSummary } from '@/lib/types';

export async function getPortfolio(): Promise<PortfolioSummary> {
  await requireSession();
  return getPortfolioImpl();
}

export async function refreshPrices(): Promise<{ updated: number; asOf: string | null }> {
  await requireSession();
  return refreshPricesImpl();
}

export async function upsertHolding(input: HoldingInput): Promise<{ id: string }> {
  await requireSession();
  return upsertHoldingImpl(input);
}

export async function deleteHolding(id: string): Promise<void> {
  await requireSession();
  return deleteHoldingImpl(id);
}
