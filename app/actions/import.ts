'use server';
import { requireSession } from '@/lib/server/session';
/**
 * CSV ingestion actions (TASK_BOARD T3.1/T3.2).
 * Thin wrappers over the ingestion engine in lib/server/ingestion.ts.
 */
import {
  importStocks as importStocksImpl,
  importTransactions as importTransactionsImpl,
} from '@/lib/server/ingestion';
import type { ColumnMapping, ImportResult } from '@/lib/types';

export async function importTransactions(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  fileName: string,
  isPersonal = true,
): Promise<ImportResult> {
  await requireSession();
  return importTransactionsImpl(rawRows, mapping, fileName, isPersonal);
}

export async function importStocks(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  fileName: string,
): Promise<ImportResult> {
  await requireSession();
  return importStocksImpl(rawRows, mapping, fileName);
}
