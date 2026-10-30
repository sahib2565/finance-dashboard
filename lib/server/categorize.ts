/**
 * Categorization engine (TASK_BOARD T3.3 · DATA_MODEL §3 categorization_rules).
 *
 * Ordered, enabled rules (priority ascending) are matched against a transaction's
 * raw description (falling back to description), with an optional amount-sign filter.
 * First match wins. Locked transactions (manual overrides) are never touched.
 *
 * The matching logic is pure/testable; DB plumbing wraps it.
 */
import { and, eq, inArray, isNull, asc } from 'drizzle-orm';

import { db } from '@/lib/db';
import { categorizationRules, transactions } from '@/lib/db/schema';
import type { RuleInput } from '@/lib/types';
import { DebtPaymentError, lockDebtLedger } from './debt-ledger';
import { compileRuleRegex, matchRuleRegex } from '@/lib/safe-regex';

export type MatchType = 'contains' | 'equals' | 'regex';
export type AmountSign = 'any' | 'debit' | 'credit';

export interface RuleLike {
  matchType: MatchType;
  pattern: string;
  amountSign: AmountSign;
  categoryId: string;
}

export interface TxnLike {
  rawDescription: string | null;
  description: string;
  type: 'debit' | 'credit';
}

/** Does a single rule match a single transaction? Pure. */
export function matchRule(rule: RuleLike, txn: TxnLike): boolean {
  // Amount-sign filter: a rule scoped to debit/credit only applies to that direction.
  if (rule.amountSign !== 'any' && rule.amountSign !== txn.type) return false;

  const haystack = (txn.rawDescription ?? txn.description ?? '').toLowerCase();
  const pattern = rule.pattern;

  switch (rule.matchType) {
    case 'equals':
      return haystack === pattern.toLowerCase().trim();
    case 'contains':
      return haystack.includes(pattern.toLowerCase().trim());
    case 'regex':
      return matchRuleRegex(pattern, txn.rawDescription ?? txn.description ?? '');
    default:
      return false;
  }
}

/**
 * Apply an ordered rule set to a transaction; first match wins.
 * `rules` MUST already be sorted by priority ascending. Returns the matched
 * categoryId, or null if nothing matched. Pure.
 */
export function firstMatchingCategory(rules: RuleLike[], txn: TxnLike): string | null {
  for (const rule of rules) {
    if (matchRule(rule, txn)) return rule.categoryId;
  }
  return null;
}

// ---------------------------------------------------------------------------
// DB-backed operations
// ---------------------------------------------------------------------------

/** Load enabled rules ordered by priority ascending (first match wins). */
async function loadEnabledRules(): Promise<RuleLike[]> {
  const rows = await db
    .select({
      matchType: categorizationRules.matchType,
      pattern: categorizationRules.pattern,
      amountSign: categorizationRules.amountSign,
      categoryId: categorizationRules.categoryId,
    })
    .from(categorizationRules)
    .where(eq(categorizationRules.enabled, true))
    .orderBy(asc(categorizationRules.priority), asc(categorizationRules.createdAt));
  return rows;
}

/**
 * Categorize a specific set of transactions (used right after ingestion).
 * Only unlocked rows are eligible. Returns the number of rows that got a category.
 */
export async function applyRulesToTransactions(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const rules = await loadEnabledRules();
  if (rules.length === 0) return 0;

  const rows = await db
    .select({
      id: transactions.id,
      rawDescription: transactions.rawDescription,
      description: transactions.description,
      type: transactions.type,
      categoryLocked: transactions.categoryLocked,
    })
    .from(transactions)
    .where(inArray(transactions.id, ids));

  let count = 0;
  for (const row of rows) {
    if (row.categoryLocked) continue;
    const categoryId = firstMatchingCategory(rules, row);
    if (categoryId) {
      await db
        .update(transactions)
        .set({ categoryId })
        .where(and(eq(transactions.id, row.id), eq(transactions.categoryLocked, false), isNull(transactions.debtId)));
      count++;
    }
  }
  return count;
}

/**
 * Re-categorize every uncategorized, unlocked transaction. Returns the count updated.
 */
export async function applyRulesToUncategorized(): Promise<number> {
  const rules = await loadEnabledRules();
  if (rules.length === 0) return 0;

  const rows = await db
    .select({
      id: transactions.id,
      rawDescription: transactions.rawDescription,
      description: transactions.description,
      type: transactions.type,
    })
    .from(transactions)
    .where(and(isNull(transactions.categoryId), eq(transactions.categoryLocked, false)));

  let count = 0;
  for (const row of rows) {
    const categoryId = firstMatchingCategory(rules, row);
    if (categoryId) {
      await db
        .update(transactions)
        .set({ categoryId })
        .where(and(eq(transactions.id, row.id), eq(transactions.categoryLocked, false), isNull(transactions.debtId)));
      count++;
    }
  }
  return count;
}

/**
 * Manual category override. Setting a category locks the row so the rules engine
 * won't change it on re-import. Passing null clears the category and unlocks it.
 */
export async function setTransactionCategory(
  id: string,
  categoryId: string | null,
): Promise<void> {
  await db.transaction(async tx => {
    await lockDebtLedger(tx);
    const [row] = await tx.select({ debtId: transactions.debtId }).from(transactions).where(eq(transactions.id, id));
    if (row?.debtId) throw new DebtPaymentError('Unlink the debt in the transaction editor before changing its category');
    await tx.update(transactions).set({ categoryId, categoryLocked: categoryId !== null }).where(eq(transactions.id, id));
  });
}

/**
 * Create a categorization rule, then re-apply it to matching unlocked transactions.
 * Returns the new rule id and how many transactions it (re)categorized.
 */
export async function createRule(
  input: RuleInput,
): Promise<{ id: string; recategorized: number }> {
  if (typeof input.pattern !== 'string' || !input.pattern.trim() || input.pattern.length > 512) {
    throw new Error('Rule patterns must contain between 1 and 512 characters');
  }
  if (input.matchType === 'regex' && !compileRuleRegex(input.pattern)) {
    throw new Error('Use a valid RE2 pattern without lookaround or backreferences');
  }
  const inserted = await db
    .insert(categorizationRules)
    .values({
      pattern: input.pattern,
      matchType: input.matchType,
      amountSign: input.amountSign,
      categoryId: input.categoryId,
      priority: input.priority ?? 100,
      enabled: true,
    })
    .returning({ id: categorizationRules.id });

  const id = inserted[0]!.id;

  // Re-apply just this rule to every unlocked transaction (don't override locked ones,
  // and don't let lower-priority existing categories block it — a new explicit rule
  // should win for the rows it matches).
  const rule: RuleLike = {
    matchType: input.matchType,
    pattern: input.pattern,
    amountSign: input.amountSign,
    categoryId: input.categoryId,
  };

  const rows = await db
    .select({
      id: transactions.id,
      rawDescription: transactions.rawDescription,
      description: transactions.description,
      type: transactions.type,
    })
    .from(transactions)
    .where(eq(transactions.categoryLocked, false));

  let recategorized = 0;
  for (const row of rows) {
    if (matchRule(rule, row)) {
      await db
        .update(transactions)
        .set({ categoryId: input.categoryId })
        .where(and(eq(transactions.id, row.id), eq(transactions.categoryLocked, false), isNull(transactions.debtId)));
      recategorized++;
    }
  }

  return { id, recategorized };
}
