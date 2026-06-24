import { describe, expect, it } from 'vitest';

import { formatCurrency, formatPercent, fromMinor, toMinor } from '@/lib/money';

describe('money: toMinor', () => {
  it('converts dollars to cents', () => {
    expect(toMinor('54.20')).toBe(5420);
    expect(toMinor(54.2)).toBe(5420);
    expect(toMinor('0')).toBe(0);
  });

  it('handles negatives', () => {
    expect(toMinor('-54.20')).toBe(-5420);
    expect(toMinor(-0.01)).toBe(-1);
  });

  it('rounds to the nearest minor unit (no float drift)', () => {
    expect(toMinor('0.005')).toBe(1); // rounds half up
    expect(toMinor('0.004')).toBe(0);
    expect(toMinor('1234.565')).toBe(123457);
    // Classic float-trap value:
    expect(toMinor('0.1') + toMinor('0.2')).toBe(30);
  });

  it('supports non-2 fraction digits', () => {
    expect(toMinor('1.23456', 4)).toBe(12346);
  });
});

describe('money: fromMinor', () => {
  it('round-trips', () => {
    expect(fromMinor(5420)).toBe(54.2);
    expect(fromMinor(-1)).toBe(-0.01);
    expect(fromMinor(0)).toBe(0);
  });
});

describe('money: formatters', () => {
  it('formats currency', () => {
    expect(formatCurrency(5420)).toBe('$54.20');
    expect(formatCurrency(-5420)).toBe('-$54.20');
  });

  it('formats percent from a fraction', () => {
    expect(formatPercent(0.1234)).toBe('12.34%');
    expect(formatPercent(-0.05, 0)).toBe('-5%');
  });
});
