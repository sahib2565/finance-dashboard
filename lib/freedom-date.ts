import { z } from "zod";

const money = z.number().finite().int().min(0).max(100_000_000_000_000);
const age = z.number().int().min(18).max(110);

export const freedomPlanSchema = z
  .object({
    currentAge: age,
    retirementAge: age,
    endAge: age,
    investedMinor: money,
    monthlyContributionMinor: money,
    monthlySpendingMinor: money,
    monthlyHealthcareMinor: money,
    monthlyMortgageMinor: money,
    mortgageEndAge: age,
    dividendYieldPct: z.number().finite().min(0).max(20),
    annualReturnPct: z.number().finite().min(-20).max(30),
    inflationPct: z.number().finite().min(0).max(15),
    monthlyOtherIncomeMinor: money,
    otherIncomeStartAge: age,
    otherIncomeInflates: z.boolean(),
    crashAtRetirement: z.boolean(),
  })
  .superRefine((plan, ctx) => {
    if (plan.retirementAge < plan.currentAge) {
      ctx.addIssue({
        code: "custom",
        path: ["retirementAge"],
        message: "Retirement age must be at least your current age.",
      });
    }
    if (plan.endAge <= plan.retirementAge || plan.endAge <= plan.currentAge) {
      ctx.addIssue({
        code: "custom",
        path: ["endAge"],
        message:
          "Plan through an age later than your current and retirement ages.",
      });
    }
  });

export type FreedomPlan = z.infer<typeof freedomPlanSchema>;
export type FreedomScenario = {
  id: string;
  name: string;
  currency: string;
  plan: FreedomPlan;
};

export function defaultFreedomPlan(
  investedMinor: number,
  monthlyContributionMinor: number,
  annualReturnPct: number,
): FreedomPlan {
  return {
    currentAge: 30,
    retirementAge: 60,
    endAge: 90,
    investedMinor,
    monthlyContributionMinor: Math.max(0, monthlyContributionMinor),
    monthlySpendingMinor: 200_000,
    monthlyHealthcareMinor: 0,
    monthlyMortgageMinor: 0,
    mortgageEndAge: 60,
    dividendYieldPct: 2,
    annualReturnPct: Math.max(-20, Math.min(30, annualReturnPct)),
    inflationPct: 3,
    monthlyOtherIncomeMinor: 0,
    otherIncomeStartAge: 67,
    otherIncomeInflates: false,
    crashAtRetirement: false,
  };
}

export type FreedomMonth = {
  month: number;
  age: number;
  inflationFactor: number;
  openingMinor: number;
  closingMinor: number;
  spendingMinor: number;
  dividendsMinor: number;
  otherIncomeMinor: number;
  soldMinor: number;
  contributionMinor: number;
  growthMinor: number;
  crashLossMinor: number;
  shortfallMinor: number;
  retired: boolean;
};

export type FreedomResult = {
  months: FreedomMonth[];
  firstRetirementMonth: FreedomMonth;
  firstShortfallMonth: number | null;
  finalValueMinor: number;
  finalRealValueMinor: number;
  onTrack: boolean;
};

/**
 * Monthly cash-flow model, not a ledger. Annual total return includes dividends.
 * Effective monthly total return is split into yield/12 and price growth; this
 * makes a fully reinvested portfolio earn exactly the annual total return.
 * At retirement: crash once, pay spending from income then shares, grow remaining
 * shares, and reinvest surplus income. Before retirement: reinvest dividends and
 * add savings at month end. Spending is financed externally while working.
 * Inflation steps once per modeled year; healthcare rises two points faster.
 */
function simulate(plan: FreedomPlan, collect: boolean): FreedomResult {
  const count = (plan.endAge - plan.currentAge) * 12;
  const retireMonth = (plan.retirementAge - plan.currentAge) * 12;
  const monthlyYield = plan.dividendYieldPct / 100 / 12;
  const priceReturn =
    Math.expm1(Math.log1p(plan.annualReturnPct / 100) / 12) - monthlyYield;
  let value = plan.investedMinor;
  let firstShortfallMonth: number | null = null;
  let firstRetirementMonth!: FreedomMonth;
  const months: FreedomMonth[] = [];

  for (let month = 0; month < count; month++) {
    const years = Math.floor(month / 12);
    const ageNow = plan.currentAge + month / 12;
    const retired = month >= retireMonth;
    const inflationFactor = (1 + plan.inflationPct / 100) ** years;
    const openingMinor = value;
    const crashLossMinor =
      month === retireMonth && plan.crashAtRetirement ? value * 0.35 : 0;
    value -= crashLossMinor;
    const spendingMinor =
      plan.monthlySpendingMinor * inflationFactor +
      plan.monthlyHealthcareMinor *
        (1 + (plan.inflationPct + 2) / 100) ** years +
      (ageNow < plan.mortgageEndAge ? plan.monthlyMortgageMinor : 0);
    const dividendsMinor = value * monthlyYield;
    const otherIncomeMinor =
      retired && ageNow >= plan.otherIncomeStartAge
        ? plan.monthlyOtherIncomeMinor *
          (plan.otherIncomeInflates ? inflationFactor : 1)
        : 0;
    const income = dividendsMinor + otherIncomeMinor;
    const requiredSale = retired ? Math.max(0, spendingMinor - income) : 0;
    const soldMinor = Math.min(value, requiredSale);
    const shortfallMinor = Math.max(0, requiredSale - soldMinor);
    // Ignore floating-point dust below half a cent, including exact exhaustion.
    if (shortfallMinor >= 0.5 && firstShortfallMonth === null)
      firstShortfallMonth = month;
    value -= soldMinor;
    const growthMinor = value * priceReturn;
    const contributionMinor = retired ? 0 : plan.monthlyContributionMinor;
    value +=
      growthMinor +
      (retired ? Math.max(0, income - spendingMinor) : dividendsMinor) +
      contributionMinor;
    if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) {
      throw new RangeError(
        "This combination exceeds the calculator’s amount limit. Reduce the return, starting value, or planning horizon.",
      );
    }
    const point: FreedomMonth = {
      month,
      age: ageNow,
      inflationFactor,
      openingMinor,
      closingMinor: value,
      spendingMinor,
      dividendsMinor,
      otherIncomeMinor,
      soldMinor,
      contributionMinor,
      growthMinor,
      crashLossMinor,
      shortfallMinor,
      retired,
    };
    if (month === retireMonth) firstRetirementMonth = point;
    if (collect) months.push(point);
  }
  return {
    months,
    firstRetirementMonth,
    firstShortfallMonth,
    finalValueMinor: Math.round(value),
    finalRealValueMinor: Math.round(
      value / (1 + plan.inflationPct / 100) ** (plan.endAge - plan.currentAge),
    ),
    onTrack: firstShortfallMonth === null,
  };
}

export function computeFreedomProjection(input: FreedomPlan): FreedomResult {
  return simulate(freedomPlanSchema.parse(input), true);
}

export type FreedomAlternatives = {
  earliestRetirementAge: number | null;
  monthlySpendingMinor: number | null;
  monthlyContributionMinor: number | null;
};

/** Each alternative changes ONE assumption. Search whole retirement ages and cents. */
export function computeFreedomAlternatives(
  input: FreedomPlan,
): FreedomAlternatives {
  const plan = freedomPlanSchema.parse(input);
  const works = (candidate: FreedomPlan) => {
    try {
      return simulate(candidate, false).onTrack;
    } catch {
      return false;
    }
  };
  let earliestRetirementAge: number | null = null;
  for (
    let retirementAge = plan.currentAge;
    retirementAge < plan.endAge;
    retirementAge++
  ) {
    if (works({ ...plan, retirementAge })) {
      earliestRetirementAge = retirementAge;
      break;
    }
  }
  let monthlySpendingMinor: number | null = null;
  let monthlyContributionMinor: number | null = null;
  if (!works(plan)) {
    if (works({ ...plan, monthlySpendingMinor: 0 })) {
      let low = 0,
        high = plan.monthlySpendingMinor;
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (works({ ...plan, monthlySpendingMinor: mid })) low = mid;
        else high = mid;
      }
      monthlySpendingMinor = low;
    }
    if (plan.retirementAge > plan.currentAge) {
      let low = plan.monthlyContributionMinor;
      let high = Math.max(low * 2, 100_000);
      while (
        high < 100_000_000_000 &&
        !works({ ...plan, monthlyContributionMinor: high })
      )
        high *= 2;
      high = Math.min(high, 100_000_000_000);
      if (works({ ...plan, monthlyContributionMinor: high })) {
        while (high - low > 1) {
          const mid = Math.floor((low + high) / 2);
          if (works({ ...plan, monthlyContributionMinor: mid })) high = mid;
          else low = mid;
        }
        monthlyContributionMinor = high;
      }
    }
  }
  return {
    earliestRetirementAge,
    monthlySpendingMinor,
    monthlyContributionMinor,
  };
}

export function freedomMonthLabel(startMonth: string, offset: number): string {
  const [year, month] = startMonth.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1 + offset, 1)));
}

export function freedomAgeLabel(currentAge: number, month: number): string {
  const years = currentAge + Math.floor(month / 12);
  const remainder = month % 12;
  return `${years}${remainder ? `y ${remainder}m` : ""}`;
}
