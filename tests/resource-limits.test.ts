import { describe, expect, it } from 'vitest';
import { matchRuleRegex, compileRuleRegex } from '@/lib/safe-regex';
import { computeProjection, computeMonteCarloBands } from '@/lib/server/projection';
const input = { currentValueMinor: 100, annualReturnPct: 7, monthlyContributionMinor: 0, horizonYears: 10 };
describe('bounded calculations and regex rules', () => {
  it.each([Infinity, NaN, 101, 1e9, -1, 1.5])('rejects invalid projection horizons (%s) before computation', horizonYears => {
    expect(() => computeProjection({ ...input, horizonYears })).toThrow();
    expect(() => computeMonteCarloBands({ ...input, horizonYears })).toThrow();
  });
  it('bounds simulation paths', () => { expect(() => computeMonteCarloBands(input, 1000000)).toThrow(); });
  it('handles a catastrophic-backtracking pattern without JS backtracking', () => {
    expect(matchRuleRegex('(a+)+$', 'a'.repeat(5000) + '!')).toBe(false);
  });
  it('rejects unsupported expressions and oversized inputs', () => {
    expect(compileRuleRegex('a'.repeat(513))).toBeNull();
    expect(compileRuleRegex('(?=a)a')).toBeNull();
    expect(matchRuleRegex('a+', 'a'.repeat(10001))).toBe(false);
    expect(matchRuleRegex('^UBER( EATS)?$', 'uber eats')).toBe(true);
  });
});
