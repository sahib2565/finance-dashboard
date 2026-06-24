import { describe, expect, it } from 'vitest';

import {
  buildAmortizationSchedule,
  monthlyInterestMinor,
  MAX_MONTHS,
} from '@/lib/server/debt';

describe('debt: monthlyInterestMinor', () => {
  it('rounds balance * apr/100/12 to minor units', () => {
    // $1000 @ 12% APR → $10.00/mo = 1000 minor
    expect(monthlyInterestMinor(100000, 12)).toBe(1000);
    // $5,000 @ 19.99% → 5000_00 * 0.1999 / 12 = 8329.166.. → 8329
    expect(monthlyInterestMinor(500000, 19.99)).toBe(8329);
  });

  it('is zero for zero balance or zero apr', () => {
    expect(monthlyInterestMinor(0, 19.99)).toBe(0);
    expect(monthlyInterestMinor(100000, 0)).toBe(0);
  });
});

describe('debt: amortization (hand-computed reference)', () => {
  // Reference case: $1,000.00 balance, 12% APR (1%/mo), $100.00 monthly payment.
  // Worked out by hand to the cent (see PR notes):
  //   month interest principal  balance
  //     1     1000     9000     91000
  //     2      910     9090     81910
  //     3      819     9181     72729
  //     4      727     9273     63456
  //     5      635     9365     54091
  //     6      541     9459     44632
  //     7      446     9554     35078
  //     8      351     9649     25429
  //     9      254     9746     15683
  //    10      157     9843      5840
  //    11       58     5840         0   (final payment trimmed to 5898)
  const result = buildAmortizationSchedule({
    balanceMinor: 100000,
    apr: 12,
    paymentMinor: 10000,
  });

  it('pays off in 11 months', () => {
    expect(result.neverPaysOff).toBe(false);
    expect(result.monthsToPayoff).toBe(11);
    expect(result.schedule).toHaveLength(11);
  });

  it('matches the reference interest/principal/balance to the cent', () => {
    const expected = [
      { interest: 1000, principal: 9000, balance: 91000 },
      { interest: 910, principal: 9090, balance: 81910 },
      { interest: 819, principal: 9181, balance: 72729 },
      { interest: 727, principal: 9273, balance: 63456 },
      { interest: 635, principal: 9365, balance: 54091 },
      { interest: 541, principal: 9459, balance: 44632 },
      { interest: 446, principal: 9554, balance: 35078 },
      { interest: 351, principal: 9649, balance: 25429 },
      { interest: 254, principal: 9746, balance: 15683 },
      { interest: 157, principal: 9843, balance: 5840 },
      { interest: 58, principal: 5840, balance: 0 },
    ];
    result.schedule.forEach((row, i) => {
      expect(row.interestMinor).toBe(expected[i]!.interest);
      expect(row.principalMinor).toBe(expected[i]!.principal);
      expect(row.balanceMinor).toBe(expected[i]!.balance);
    });
  });

  it('final payment is trimmed so the balance lands exactly on zero', () => {
    const last = result.schedule[result.schedule.length - 1]!;
    expect(last.balanceMinor).toBe(0);
    expect(last.paymentMinor).toBe(5898);
    expect(last.paymentMinor).toBe(last.principalMinor + last.interestMinor);
  });

  it('total interest equals the sum of period interest (5898)', () => {
    expect(result.totalInterestMinor).toBe(5898);
    const summed = result.schedule.reduce((acc, r) => acc + r.interestMinor, 0);
    expect(result.totalInterestMinor).toBe(summed);
  });

  it('total principal repaid equals the original balance', () => {
    const principal = result.schedule.reduce((acc, r) => acc + r.principalMinor, 0);
    expect(principal).toBe(100000);
  });
});

describe('debt: zero-interest loan', () => {
  it('amortizes by the flat payment with no interest', () => {
    const r = buildAmortizationSchedule({ balanceMinor: 30000, apr: 0, paymentMinor: 10000 });
    expect(r.monthsToPayoff).toBe(3);
    expect(r.totalInterestMinor).toBe(0);
    expect(r.schedule[r.schedule.length - 1]!.balanceMinor).toBe(0);
  });
});

describe('debt: never pays off', () => {
  it('returns nulls when the payment cannot cover monthly interest', () => {
    // $10,000 @ 24% → interest month 1 = 200_00 = 20000; payment 10000 < interest.
    const r = buildAmortizationSchedule({
      balanceMinor: 1000000,
      apr: 24,
      paymentMinor: 10000,
    });
    expect(r.neverPaysOff).toBe(true);
    expect(r.monthsToPayoff).toBeNull();
    expect(r.payoffDate).toBeNull();
    expect(r.schedule).toHaveLength(0);
  });

  it('treats payment exactly equal to interest as never paying off', () => {
    // interest month 1 = round(100000 * 0.12/12) = 1000; payment = 1000.
    const r = buildAmortizationSchedule({
      balanceMinor: 100000,
      apr: 12,
      paymentMinor: 1000,
    });
    expect(r.neverPaysOff).toBe(true);
    expect(r.monthsToPayoff).toBeNull();
  });

  it('zero / negative payment never pays off', () => {
    expect(buildAmortizationSchedule({ balanceMinor: 100000, apr: 12, paymentMinor: 0 }).neverPaysOff).toBe(
      true,
    );
  });
});

describe('debt: edge cases', () => {
  it('zero balance is already paid off (empty schedule, not "never")', () => {
    const r = buildAmortizationSchedule({ balanceMinor: 0, apr: 12, paymentMinor: 10000 });
    expect(r.neverPaysOff).toBe(false);
    expect(r.monthsToPayoff).toBeNull();
    expect(r.schedule).toHaveLength(0);
  });

  it('caps a very long schedule at MAX_MONTHS', () => {
    // Tiny payment just above interest → very long payoff; ensure it does not exceed cap.
    const r = buildAmortizationSchedule({
      balanceMinor: 100000000, // $1,000,000
      apr: 6,
      paymentMinor: 500100, // just above month-1 interest of 500000
    });
    expect(r.schedule.length).toBeLessThanOrEqual(MAX_MONTHS);
  });
});
