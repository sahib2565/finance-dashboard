'use server';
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
  return getOverviewImpl();
}

export async function getSpendByCategory(range?: DateRange): Promise<CategorySpend[]> {
  return getSpendByCategoryImpl(range);
}

export async function getSpendTrend(range?: DateRange): Promise<SpendTrendPoint[]> {
  return getSpendTrendImpl(range);
}

export async function getTopMerchants(range?: DateRange, limit = 10): Promise<MerchantSpend[]> {
  return getTopMerchantsImpl(range, limit);
}

export async function getTransactionMonths(): Promise<string[]> {
  return listTransactionMonthsImpl();
}
