'use server';
import { requireSession } from '@/lib/server/session';
/**
 * Analytics actions (TASK_BOARD T3.8). Wrappers over lib/server/analytics.ts.
 */
import {
  getOverview as getOverviewImpl,
  getSpendByCategory as getSpendByCategoryImpl,
  getSpendTrend as getSpendTrendImpl,
  getTopMerchants as getTopMerchantsImpl,
  listTransactionMonths as listTransactionMonthsImpl,
} from '@/lib/server/analytics';
import type {
  CategorySpend,
  DateRange,
  MerchantSpend,
  OverviewSummary,
  SpendTrendPoint,
} from '@/lib/types';

export async function getOverview(): Promise<OverviewSummary> {
  await requireSession();
  return getOverviewImpl();
}

export async function getSpendByCategory(range?: DateRange): Promise<CategorySpend[]> {
  await requireSession();
  return getSpendByCategoryImpl(range);
}

export async function getSpendTrend(range?: DateRange): Promise<SpendTrendPoint[]> {
  await requireSession();
  return getSpendTrendImpl(range);
}

export async function getTopMerchants(range?: DateRange, limit = 10): Promise<MerchantSpend[]> {
  await requireSession();
  return getTopMerchantsImpl(range, limit);
}

export async function getTransactionMonths(): Promise<string[]> {
  await requireSession();
  return listTransactionMonthsImpl();
}
