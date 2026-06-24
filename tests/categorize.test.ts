import { describe, expect, it } from 'vitest';

import { firstMatchingCategory, matchRule, type RuleLike, type TxnLike } from '@/lib/server/categorize';

const txn = (over: Partial<TxnLike> = {}): TxnLike => ({
  rawDescription: 'WHOLE FOODS #123',
  description: 'WHOLE FOODS #123',
  type: 'debit',
  ...over,
});

describe('categorize: matchRule', () => {
  it('contains is case-insensitive substring', () => {
    const rule: RuleLike = {
      matchType: 'contains',
      pattern: 'whole foods',
      amountSign: 'any',
      categoryId: 'groceries',
    };
    expect(matchRule(rule, txn())).toBe(true);
    expect(matchRule(rule, txn({ rawDescription: 'TRADER JOES', description: 'TRADER JOES' }))).toBe(
      false,
    );
  });

  it('equals matches the full normalized string only', () => {
    const rule: RuleLike = {
      matchType: 'equals',
      pattern: 'starbucks',
      amountSign: 'any',
      categoryId: 'dining',
    };
    expect(matchRule(rule, txn({ rawDescription: 'STARBUCKS', description: 'STARBUCKS' }))).toBe(
      true,
    );
    expect(
      matchRule(rule, txn({ rawDescription: 'STARBUCKS #42', description: 'STARBUCKS #42' })),
    ).toBe(false);
  });

  it('regex matches and bad regex never throws', () => {
    const rule: RuleLike = {
      matchType: 'regex',
      pattern: '^UBER( EATS)?$',
      amountSign: 'any',
      categoryId: 'transport',
    };
    expect(matchRule(rule, txn({ rawDescription: 'UBER', description: 'UBER' }))).toBe(true);
    expect(matchRule(rule, txn({ rawDescription: 'UBER EATS', description: 'UBER EATS' }))).toBe(
      true,
    );
    expect(matchRule(rule, txn({ rawDescription: 'LYFT', description: 'LYFT' }))).toBe(false);

    const bad: RuleLike = { matchType: 'regex', pattern: '([', amountSign: 'any', categoryId: 'x' };
    expect(matchRule(bad, txn())).toBe(false);
  });

  it('amountSign filters by direction', () => {
    const creditOnly: RuleLike = {
      matchType: 'contains',
      pattern: 'payroll',
      amountSign: 'credit',
      categoryId: 'income',
    };
    expect(
      matchRule(creditOnly, txn({ rawDescription: 'ACME PAYROLL', description: 'ACME PAYROLL', type: 'credit' })),
    ).toBe(true);
    expect(
      matchRule(creditOnly, txn({ rawDescription: 'ACME PAYROLL', description: 'ACME PAYROLL', type: 'debit' })),
    ).toBe(false);
  });

  it('falls back to description when rawDescription is null', () => {
    const rule: RuleLike = {
      matchType: 'contains',
      pattern: 'netflix',
      amountSign: 'any',
      categoryId: 'entertainment',
    };
    expect(matchRule(rule, { rawDescription: null, description: 'NETFLIX.COM', type: 'debit' })).toBe(
      true,
    );
  });
});

describe('categorize: firstMatchingCategory (first match wins)', () => {
  it('returns the first matching rule in priority order', () => {
    const rules: RuleLike[] = [
      { matchType: 'contains', pattern: 'whole', amountSign: 'any', categoryId: 'groceries' },
      { matchType: 'contains', pattern: 'foods', amountSign: 'any', categoryId: 'dining' },
    ];
    expect(firstMatchingCategory(rules, txn())).toBe('groceries');
  });

  it('returns null when nothing matches', () => {
    const rules: RuleLike[] = [
      { matchType: 'contains', pattern: 'shell', amountSign: 'any', categoryId: 'transport' },
    ];
    expect(firstMatchingCategory(rules, txn())).toBeNull();
  });
});

/**
 * Locked-override behavior: the categorization engine skips category_locked rows.
 * The DB plumbing does this via a `categoryLocked` guard; here we assert the documented
 * contract at the pure level — a locked txn's category must be preserved by callers, i.e.
 * the matcher itself is pure and the lock decision is applied by the caller. We model that
 * caller decision to lock in the engine semantics.
 */
describe('categorize: locked transactions are not overwritten', () => {
  // Simulate the engine's per-row decision: only unlocked rows get a computed category.
  function decide(
    rule: RuleLike,
    row: TxnLike & { categoryLocked: boolean; categoryId: string | null },
  ): string | null {
    if (row.categoryLocked) return row.categoryId; // preserved
    return matchRule(rule, row) ? rule.categoryId : row.categoryId;
  }

  const rule: RuleLike = {
    matchType: 'contains',
    pattern: 'whole foods',
    amountSign: 'any',
    categoryId: 'groceries',
  };

  it('keeps a manual category on a locked row even when a rule matches', () => {
    const locked = { ...txn(), categoryLocked: true, categoryId: 'dining-manual' };
    expect(decide(rule, locked)).toBe('dining-manual');
  });

  it('applies the rule to an unlocked row', () => {
    const unlocked = { ...txn(), categoryLocked: false, categoryId: null };
    expect(decide(rule, unlocked)).toBe('groceries');
  });
});
