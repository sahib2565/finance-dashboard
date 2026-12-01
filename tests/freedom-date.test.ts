import { describe, expect, it } from "vitest";
import {
  computeFreedomAlternatives,
  computeFreedomProjection,
  defaultFreedomPlan,
  freedomAgeLabel,
  freedomMonthLabel,
  freedomPlanSchema,
  type FreedomPlan,
} from "@/lib/freedom-date";

const base: FreedomPlan = {
  ...defaultFreedomPlan(12_000_000, 0, 0),
  currentAge: 40,
  retirementAge: 40,
  endAge: 42,
  monthlySpendingMinor: 100_000,
  dividendYieldPct: 0,
  inflationPct: 0,
};

describe("Freedom Date monthly cash flows", () => {
  it("draws down exactly spending with zero return and no dividends", () => {
    const result = computeFreedomProjection(base);
    expect(result.finalValueMinor).toBe(9_600_000);
    expect(result.months).toHaveLength(24);
    expect(result.firstRetirementMonth.soldMinor).toBe(100_000);
    expect(result.onTrack).toBe(true);
  });

  it("reports the first partially unfunded month, never a negative balance", () => {
    const result = computeFreedomProjection({
      ...base,
      investedMinor: 250_000,
    });
    expect(result.firstShortfallMonth).toBe(2);
    expect(result.months[2]).toMatchObject({
      soldMinor: 50_000,
      shortfallMinor: 50_000,
      closingMinor: 0,
    });
    expect(result.months[3]).toMatchObject({
      dividendsMinor: 0,
      soldMinor: 0,
      shortfallMinor: 100_000,
    });
    expect(result.months.every((month) => month.closingMinor >= 0)).toBe(true);
    expect(result.onTrack).toBe(false);
  });

  it("allows exact exhaustion on the final payment without falsely reporting a shortfall", () => {
    const result = computeFreedomProjection({
      ...base,
      investedMinor: 2_400_000,
    });
    expect(result.finalValueMinor).toBe(0);
    expect(result.firstShortfallMonth).toBeNull();
  });

  it("matches effective annual total return plus an end-of-month annuity before retirement", () => {
    const input = {
      ...base,
      retirementAge: 41,
      annualReturnPct: 7,
      dividendYieldPct: 3,
      monthlyContributionMinor: 10_000,
    };
    const result = computeFreedomProjection(input);
    const r = 1.07 ** (1 / 12) - 1;
    const expected = base.investedMinor * 1.07 + 10_000 * ((1.07 - 1) / r);
    expect(result.months[11].closingMinor).toBeCloseTo(expected, 5);
    expect(result.months[11].soldMinor).toBe(0);
    expect(result.months[12].contributionMinor).toBe(0);
    // Changing only the yield cannot manufacture extra total return when reinvesting.
    const highYield = computeFreedomProjection({
      ...input,
      dividendYieldPct: 12,
    });
    expect(highYield.months[11].closingMinor).toBeCloseTo(expected, 5);
  });

  it("pays with dividends first and applies price growth only to remaining shares", () => {
    const result = computeFreedomProjection({
      ...base,
      dividendYieldPct: 6,
      annualReturnPct: 7,
    });
    const first = result.firstRetirementMonth;
    expect(first.dividendsMinor).toBe(60_000);
    expect(first.soldMinor).toBe(40_000);
    expect(first.closingMinor).toBeCloseTo(
      (12_000_000 - 40_000) * (1 + (1.07 ** (1 / 12) - 1) - 0.06 / 12),
      5,
    );
  });

  it("reinvests surplus income instead of silently discarding it", () => {
    const result = computeFreedomProjection({
      ...base,
      monthlySpendingMinor: 0,
      annualReturnPct: 7,
      dividendYieldPct: 3,
    });
    expect(result.finalValueMinor).toBe(
      Math.round(base.investedMinor * 1.07 ** 2),
    );
    expect(result.months.every((month) => month.soldMinor === 0)).toBe(true);
  });

  it("steps inflation annually and adds healthcare inflation without inflating the mortgage", () => {
    const result = computeFreedomProjection({
      ...base,
      inflationPct: 3,
      monthlyHealthcareMinor: 10_000,
      monthlyMortgageMinor: 20_000,
      mortgageEndAge: 42,
    });
    expect(result.months[0].spendingMinor).toBe(130_000);
    expect(result.months[11].spendingMinor).toBe(130_000);
    expect(result.months[12].spendingMinor).toBe(103_000 + 10_500 + 20_000);
    expect(result.finalRealValueMinor).toBe(
      Math.round(result.finalValueMinor / 1.03 ** 2),
    );
    const paidOff = computeFreedomProjection({
      ...base,
      monthlyMortgageMinor: 20_000,
      mortgageEndAge: 41,
    });
    expect(paidOff.months[11].spendingMinor).toBe(120_000);
    expect(paidOff.months[12].spendingMinor).toBe(100_000);
  });

  it("applies the 35% shock exactly once before the first retirement cash flow", () => {
    const result = computeFreedomProjection({
      ...base,
      retirementAge: 41,
      crashAtRetirement: true,
    });
    expect(result.months[11].closingMinor).toBe(base.investedMinor);
    expect(result.months[12].crashLossMinor).toBe(4_200_000);
    expect(result.months[12].closingMinor).toBe(7_700_000);
    expect(
      result.months.filter((month) => month.crashLossMinor > 0),
    ).toHaveLength(1);
    const immediate = computeFreedomProjection({
      ...base,
      crashAtRetirement: true,
    });
    expect(immediate.months[0].crashLossMinor).toBe(4_200_000);
  });

  it("starts other income at the chosen age and distinguishes fixed from inflation-linked income", () => {
    const input = {
      ...base,
      investedMinor: 0,
      monthlyOtherIncomeMinor: 100_000,
      otherIncomeStartAge: 41,
      inflationPct: 3,
    };
    const fixed = computeFreedomProjection(input);
    expect(fixed.months[11].otherIncomeMinor).toBe(0);
    expect(fixed.months[12].otherIncomeMinor).toBe(100_000);
    expect(fixed.months[12].shortfallMinor).toBe(3_000);
    const linked = computeFreedomProjection({
      ...input,
      otherIncomeInflates: true,
    });
    expect(linked.months[12].otherIncomeMinor).toBe(103_000);
    expect(linked.months[12].shortfallMinor).toBe(0);
    expect(linked.firstShortfallMonth).toBe(0); // Later income does not erase the earlier failure.
  });

  it("keeps the cash-flow accounting identity with healthcare, pensions, and a crash", () => {
    const result = computeFreedomProjection({
      ...base,
      retirementAge: 41,
      annualReturnPct: 6,
      dividendYieldPct: 3,
      monthlyContributionMinor: 20_000,
      inflationPct: 3,
      crashAtRetirement: true,
      monthlyHealthcareMinor: 5_000,
      monthlyOtherIncomeMinor: 30_000,
      otherIncomeStartAge: 41,
    });
    for (const month of result.months) {
      const expected =
        month.openingMinor -
        month.crashLossMinor +
        month.growthMinor +
        month.dividendsMinor +
        month.otherIncomeMinor +
        month.contributionMinor -
        (month.retired ? month.spendingMinor : 0) +
        month.shortfallMinor;
      expect(month.closingMinor).toBeCloseTo(expected, 6);
    }
  });

  it("handles negative returns and yield above total return without negative holdings", () => {
    const result = computeFreedomProjection({
      ...base,
      annualReturnPct: -20,
      dividendYieldPct: 20,
    });
    expect(result.finalValueMinor).toBeLessThan(base.investedMinor);
    expect(
      result.months.every(
        (month) =>
          Number.isFinite(month.closingMinor) && month.closingMinor >= 0,
      ),
    ).toBe(true);
  });
});

describe("Freedom Date what-if alternatives and validation", () => {
  it("finds an independently viable spending level and retirement age", () => {
    const input = { ...base, investedMinor: 1_200_000 };
    const alternatives = computeFreedomAlternatives(input);
    expect(alternatives.earliestRetirementAge).toBe(41);
    expect(alternatives.monthlySpendingMinor).toBe(50_000);
    expect(alternatives.monthlyContributionMinor).toBeNull(); // Already retiring; saving more is unavailable.
    expect(
      computeFreedomProjection({
        ...input,
        monthlySpendingMinor: alternatives.monthlySpendingMinor!,
      }).onTrack,
    ).toBe(true);
  });

  it("finds the savings needed before retirement", () => {
    const input = { ...base, investedMinor: 0, retirementAge: 41 };
    const alternatives = computeFreedomAlternatives(input);
    expect(alternatives.monthlyContributionMinor).toBe(100_000);
    expect(
      computeFreedomProjection({
        ...input,
        monthlyContributionMinor: alternatives.monthlyContributionMinor!,
      }).onTrack,
    ).toBe(true);
    expect(
      computeFreedomProjection({
        ...input,
        monthlyContributionMinor: alternatives.monthlyContributionMinor! - 1,
      }).onTrack,
    ).toBe(false);
  });

  it("reports no viable single change when fixed costs cannot be funded", () => {
    const alternatives = computeFreedomAlternatives({
      ...base,
      investedMinor: 0,
      monthlyMortgageMinor: 100_000,
      mortgageEndAge: 90,
    });
    expect(alternatives).toEqual({
      earliestRetirementAge: null,
      monthlySpendingMinor: null,
      monthlyContributionMinor: null,
    });
  });

  it.each([
    { currentAge: NaN },
    { retirementAge: 39 },
    { endAge: 40 },
    { investedMinor: -1 },
    { monthlySpendingMinor: Infinity },
    { dividendYieldPct: 21 },
    { annualReturnPct: 31 },
    { inflationPct: -1 },
    { monthlyContributionMinor: 0.5 },
    { endAge: 111 },
  ])("rejects invalid assumptions: %j", (patch) => {
    expect(freedomPlanSchema.safeParse({ ...base, ...patch }).success).toBe(
      false,
    );
  });

  it("fails explicitly when extreme compounding exceeds safe monetary precision", () => {
    expect(() =>
      computeFreedomProjection({
        ...base,
        investedMinor: 100_000_000_000_000,
        endAge: 110,
        annualReturnPct: 30,
        monthlySpendingMinor: 0,
      }),
    ).toThrow("amount limit");
  });

  it("formats calendar and age offsets across year boundaries", () => {
    expect(freedomMonthLabel("2026-12", 1)).toBe("Jan 2027");
    expect(freedomMonthLabel("2026-12", 24)).toBe("Dec 2028");
    expect(freedomAgeLabel(40, 0)).toBe("40");
    expect(freedomAgeLabel(40, 14)).toBe("41y 2m");
  });
});
