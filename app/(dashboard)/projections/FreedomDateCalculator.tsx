"use client";

import * as React from "react";
import {
  CalendarDays,
  RotateCcw,
  Save,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteFreedomScenario,
  saveFreedomScenario,
} from "@/app/actions/freedom-date";
import { FreedomDateChart } from "@/components/charts/FreedomDateChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";
import {
  computeFreedomAlternatives,
  computeFreedomProjection,
  defaultFreedomPlan,
  freedomAgeLabel,
  freedomMonthLabel,
  freedomPlanSchema,
  type FreedomPlan,
  type FreedomResult,
  type FreedomScenario,
} from "@/lib/freedom-date";

type Props = {
  currency: string;
  portfolioValueMinor: number | null;
  defaultContributionMinor: number;
  defaultReturnPct: number;
  startMonth: string;
  scenarios: FreedomScenario[];
  scenariosUnavailable?: boolean;
  active?: boolean;
};

function NumberField({
  name,
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  help,
  invalid = false,
  range = false,
}: {
  name: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  help?: string;
  invalid?: boolean;
  range?: boolean;
}) {
  const id = `freedom-${name}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        inputMode={step < 1 ? "decimal" : "numeric"}
        value={Number.isFinite(value) ? value : ""}
        aria-invalid={invalid}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(event) =>
          onChange(event.target.value === "" ? NaN : Number(event.target.value))
        }
      />
      {range && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : min}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[var(--primary)]"
        />
      )}
      {help && (
        <p
          id={`${id}-help`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {help}
        </p>
      )}
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-lg bg-secondary p-1"
    >
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={value === option.value ? "default" : "ghost"}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function YearlyMath({
  plan,
  result,
  currency,
  todayMoney,
  startMonth,
}: {
  plan: FreedomPlan;
  result: FreedomResult;
  currency: string;
  todayMoney: boolean;
  startMonth: string;
}) {
  const fmt = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });
  const rows = Array.from(
    { length: plan.endAge - plan.currentAge },
    (_, index) => {
      const months = result.months.slice(index * 12, (index + 1) * 12);
      const factor = todayMoney ? months[0].inflationFactor : 1;
      const sum = (
        key:
          | "dividendsMinor"
          | "otherIncomeMinor"
          | "soldMinor"
          | "contributionMinor"
          | "growthMinor"
          | "crashLossMinor"
          | "shortfallMinor",
      ) => months.reduce((total, point) => total + point[key], 0) / factor;
      return {
        age: plan.currentAge + index,
        values: [
          months[0].openingMinor / factor,
          sum("contributionMinor"),
          sum("dividendsMinor"),
          sum("otherIncomeMinor"),
          months.reduce(
            (total, point) => total + (point.retired ? point.spendingMinor : 0),
            0,
          ) / factor,
          sum("soldMinor"),
          sum("growthMinor"),
          sum("crashLossMinor"),
          sum("shortfallMinor"),
          months[11].closingMinor /
            (todayMoney ? (1 + plan.inflationPct / 100) ** (index + 1) : 1),
        ],
      };
    },
  );
  return (
    <details className="rounded-2xl border border-border bg-card">
      <summary className="cursor-pointer px-5 py-4 font-heading text-sm font-semibold">
        Show the math · year by year
      </summary>
      <p className="px-5 pb-4 text-xs text-muted-foreground">
        Each row starts at the stated age and runs for 12 months. Spending is
        withdrawn only after retirement. Share sales fund spending; they are not
        an additional expense.{" "}
        {todayMoney
          ? "Flows use that year’s purchasing power; closing balances use the following year’s inflation adjustment."
          : "Amounts are in the money of each future year."}
      </p>
      <div
        className="overflow-x-auto px-5 pb-5"
        tabIndex={0}
        role="region"
        aria-label="Yearly retirement calculations"
      >
        <table className="w-full text-right text-xs tabular">
          <caption className="sr-only">
            Annual retirement cash flows in {todayMoney ? "today’s" : "nominal"}{" "}
            {currency}
          </caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              {[
                "Age / starting month",
                "Opening",
                "Savings",
                "Dividends",
                "Other income",
                "Spending",
                "Shares sold",
                "Price growth",
                "Crash loss",
                "Unfunded",
                "Closing",
              ].map((name) => (
                <th
                  key={name}
                  scope="col"
                  className="whitespace-nowrap px-3 py-3 font-medium first:pl-0 first:text-left"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={row.age}
                className="border-b border-border last:border-0"
              >
                <th
                  scope="row"
                  className="whitespace-nowrap py-3 pr-3 text-left font-medium"
                >
                  {row.age} · {freedomMonthLabel(startMonth, index * 12)}
                </th>
                {row.values.map((value, i) => (
                  <td
                    key={i}
                    className={cn(
                      "whitespace-nowrap px-3 py-3",
                      i === 8 && value >= 0.5 && "text-negative",
                    )}
                  >
                    {fmt.format(value / 100)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function FreedomDateCalculator({
  currency,
  portfolioValueMinor,
  defaultContributionMinor,
  defaultReturnPct,
  startMonth,
  scenarios,
  scenariosUnavailable,
  active = true,
}: Props) {
  const defaults = React.useMemo(
    () =>
      defaultFreedomPlan(
        portfolioValueMinor ?? 0,
        defaultContributionMinor,
        defaultReturnPct,
      ),
    [portfolioValueMinor, defaultContributionMinor, defaultReturnPct],
  );
  const [draft, setDraft] = React.useState(defaults);
  const [view, setView] = React.useState<"income" | "balance">("income");
  const [moneyView, setMoneyView] = React.useState<"nominal" | "today">(
    "nominal",
  );
  const [scenarioName, setScenarioName] = React.useState("");
  const [saving, startSaving] = React.useTransition();
  const money = React.useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }),
    [currency],
  );
  const fmt = (minor: number) => money.format(minor / 100);
  const todayMoney = moneyView === "today";
  const calculation = React.useMemo(() => {
    const parsed = freedomPlanSchema.safeParse(draft);
    if (!parsed.success)
      return {
        error: parsed.error.issues
          .map((issue) => `${String(issue.path[0])}: ${issue.message}`)
          .join(" "),
        fields: parsed.error.issues.map((issue) => issue.path[0]),
      };
    try {
      return {
        result: computeFreedomProjection(parsed.data),
        alternatives: computeFreedomAlternatives(parsed.data),
        plan: parsed.data,
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Unable to calculate this plan.",
        fields: [],
      };
    }
  }, [draft]);
  function update<K extends keyof FreedomPlan>(key: K, value: FreedomPlan[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }
  function numeric(
    key: keyof FreedomPlan,
    label: string,
    extra: Partial<React.ComponentProps<typeof NumberField>> = {},
  ) {
    return (
      <NumberField
        name={key}
        label={label}
        value={draft[key] as number}
        onChange={(value) => update(key, value)}
        invalid={calculation.fields?.includes(key)}
        {...extra}
      />
    );
  }
  function amount(key: keyof FreedomPlan, label: string, help?: string) {
    return numeric(key, `${label} (${currency})`, {
      value: (draft[key] as number) / 100,
      max: 1_000_000_000_000,
      step: 0.01,
      help,
      onChange: (value) => update(key, Math.round(value * 100)),
    });
  }
  const result = calculation.result;
  const plan = calculation.plan;
  const alternatives = calculation.alternatives;
  const first = result?.firstRetirementMonth;
  const divisor = todayMoney && first ? first.inflationFactor : 1;
  const coverage = first
    ? first.spendingMinor > 0
      ? Math.min(100, (first.dividendsMinor / first.spendingMinor) * 100)
      : 100
    : 0;
  const earliest = alternatives?.earliestRetirementAge;

  function save() {
    if (!plan || !scenarioName.trim()) return;
    startSaving(async () => {
      try {
        await saveFreedomScenario({
          name: scenarioName.trim(),
          currency,
          plan,
        });
        setScenarioName("");
        toast.success("Freedom plan saved");
      } catch {
        toast.error("Couldn't save the freedom plan. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-semibold">
            Freedom Date Calculator
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Explore when you could stop working and how long your investments
            could pay for your life.
          </p>
        </div>
        <Button variant="outline" onClick={() => setDraft(defaults)}>
          <RotateCcw />
          Reset assumptions
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
        <span className="flex items-center gap-2">
          <Wallet className="size-4 text-primary" />
          Portfolio now:{" "}
          <strong className="tabular">
            {portfolioValueMinor === null
              ? "Unavailable"
              : fmt(portfolioValueMinor)}
          </strong>
        </span>
        <span className="text-muted-foreground">
          Yield and returns are assumptions. Adjust the example ages and
          spending to your plan.
        </span>
      </div>
      {portfolioValueMinor === null && (
        <p role="alert" className="text-sm text-warning">
          Live portfolio valuation is unavailable. Enter an invested amount
          below to model a hypothetical plan.
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {calculation.error ? (
            <div
              role="alert"
              className="rounded-xl border border-negative/30 bg-negative/5 p-5 text-sm text-negative"
            >
              Check your assumptions. {calculation.error}
            </div>
          ) : (
            result &&
            plan &&
            first &&
            alternatives && (
              <>
                <div
                  className={cn(
                    "rounded-2xl border p-5",
                    result.onTrack
                      ? "border-positive/30 bg-positive/5"
                      : "border-warning/30 bg-warning/5",
                  )}
                  role="status"
                >
                  <div className="flex items-start gap-3">
                    <CalendarDays
                      className={cn(
                        "mt-1 size-5 shrink-0",
                        result.onTrack ? "text-positive" : "text-warning",
                      )}
                    />
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        Your retirement plan
                      </p>
                      <h3 className="mt-1 font-heading text-xl font-semibold">
                        {result.onTrack
                          ? `Spending covered through age ${plan.endAge}`
                          : `First shortfall at age ${freedomAgeLabel(plan.currentAge, result.firstShortfallMonth!)}`}
                      </h3>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Retire at {plan.retirementAge} in{" "}
                        {freedomMonthLabel(
                          startMonth,
                          (plan.retirementAge - plan.currentAge) * 12,
                        )}
                        .{" "}
                        {result.onTrack
                          ? "Dividends, other income, and share sales cover your modeled spending for the full plan."
                          : `The first month you cannot fully fund spending is ${freedomMonthLabel(startMonth, result.firstShortfallMonth!)}.`}
                      </p>
                      <p className="mt-2 text-sm">
                        {earliest != null
                          ? `Earliest modeled freedom date: ${freedomMonthLabel(startMonth, (earliest - plan.currentAge) * 12)} · age ${earliest}.`
                          : `No retirement age tested covers spending through ${plan.endAge}.`}{" "}
                        <span className="text-muted-foreground">
                          Checked in whole-year steps under these assumptions.
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <StatCard
                    label={`Monthly spending at ${plan.retirementAge}`}
                    value={fmt(first.spendingMinor / divisor)}
                    footnote={
                      todayMoney
                        ? "In today’s purchasing power"
                        : "In retirement-year money"
                    }
                  />
                  <StatCard
                    label={`Monthly dividends at ${plan.retirementAge}`}
                    value={fmt(first.dividendsMinor / divisor)}
                    footnote={`${coverage.toFixed(0)}% of spending covered without selling shares`}
                  />
                  <StatCard
                    label="Shares sold in first retirement month"
                    value={fmt(first.soldMinor / divisor)}
                    footnote={
                      first.shortfallMinor >= 0.5
                        ? `${fmt(first.shortfallMinor / divisor)} still unfunded`
                        : "After dividends and other income pay their share"
                    }
                  />
                  <StatCard
                    label={`Portfolio remaining at ${plan.endAge}`}
                    value={fmt(
                      todayMoney
                        ? result.finalRealValueMinor
                        : result.finalValueMinor,
                    )}
                    footnote={
                      todayMoney
                        ? "In today’s purchasing power"
                        : `${fmt(result.finalRealValueMinor)} in today’s money`
                    }
                  />
                </div>
                <SectionCard
                  title="Your path through retirement"
                  description="Move the assumptions to see how your plan changes."
                >
                  <div className="mb-4 flex flex-wrap gap-2">
                    <Choice
                      label="Chart view"
                      value={view}
                      onChange={setView}
                      options={[
                        { value: "income", label: "Income vs spending" },
                        { value: "balance", label: "Portfolio value" },
                      ]}
                    />
                    <Choice
                      label="Money view"
                      value={moneyView}
                      onChange={setMoneyView}
                      options={[
                        { value: "nominal", label: "Actual money" },
                        { value: "today", label: "Today’s money" },
                      ]}
                    />
                  </div>
                  {active && (
                    <FreedomDateChart
                      plan={plan}
                      result={result}
                      currency={currency}
                      startMonth={startMonth}
                      todayMoney={todayMoney}
                      view={view}
                    />
                  )}
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    Horizontal axis: age. Before retirement, your paycheck
                    covers spending and dividends are reinvested. After
                    retirement, income pays first, then shares are sold for the
                    gap.{" "}
                    {todayMoney
                      ? "All chart amounts are adjusted for inflation."
                      : "Spending steps up each year with inflation."}
                  </p>
                </SectionCard>
                {!result.onTrack && (
                  <SectionCard
                    title="What could change the result?"
                    description={`Each option changes one assumption to cover spending through age ${plan.endAge}.`}
                  >
                    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                      {earliest !== null &&
                        earliest !== undefined &&
                        earliest > plan.retirementAge && (
                          <div className="space-y-3 rounded-xl bg-secondary/60 p-4">
                            <p className="text-sm">
                              Retire at <strong>{earliest}</strong>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              More years saving and fewer years drawing down.
                            </p>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => update("retirementAge", earliest)}
                            >
                              Try later retirement
                            </Button>
                          </div>
                        )}
                      {alternatives.monthlySpendingMinor !== null && (
                        <div className="space-y-3 rounded-xl bg-secondary/60 p-4">
                          <p className="text-sm">
                            Living costs of{" "}
                            <strong>
                              {fmt(alternatives.monthlySpendingMinor)}/mo
                            </strong>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Today’s money, excluding your separate healthcare
                            and mortgage.
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              update(
                                "monthlySpendingMinor",
                                alternatives.monthlySpendingMinor!,
                              )
                            }
                          >
                            Try lower spending
                          </Button>
                        </div>
                      )}
                      {alternatives.monthlyContributionMinor !== null && (
                        <div className="space-y-3 rounded-xl bg-secondary/60 p-4">
                          <p className="text-sm">
                            Save{" "}
                            <strong>
                              {fmt(alternatives.monthlyContributionMinor)}/mo
                            </strong>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Total monthly savings until your selected retirement
                            age.
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              update(
                                "monthlyContributionMinor",
                                alternatives.monthlyContributionMinor!,
                              )
                            }
                          >
                            Try more savings
                          </Button>
                        </div>
                      )}
                    </div>
                    {earliest === null &&
                      alternatives.monthlySpendingMinor === null &&
                      alternatives.monthlyContributionMinor === null && (
                        <p className="text-sm text-muted-foreground">
                          No single change found within the calculator’s limits.
                          Review healthcare, mortgage, other income, and the
                          length of your plan.
                        </p>
                      )}
                  </SectionCard>
                )}
              </>
            )
          )}
        </div>
        <div className="order-first space-y-5 lg:order-last">
          <SectionCard title="Your timeline" contentClassName="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {numeric("currentAge", "Age now", { min: 18, max: 109 })}
              {numeric("retirementAge", "Retire at", { min: 18, max: 109 })}
            </div>
            {numeric("endAge", "Plan through age", { min: 19, max: 110 })}
            {amount(
              "monthlyContributionMinor",
              "Monthly savings",
              "Added at month end until retirement; stays fixed in nominal money.",
            )}
            {amount(
              "monthlySpendingMinor",
              "Monthly living costs",
              "Today’s money. Exclude healthcare and mortgage if entered separately below.",
            )}
          </SectionCard>
          <SectionCard title="Market assumptions" contentClassName="space-y-4">
            {amount(
              "investedMinor",
              "Invested today",
              "Starts from your portfolio. Edit to explore a hypothetical balance.",
            )}
            {portfolioValueMinor !== null && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => update("investedMinor", portfolioValueMinor)}
              >
                Use current portfolio value
              </Button>
            )}
            {numeric("dividendYieldPct", "Dividend yield (%)", {
              min: 0,
              max: 20,
              step: 0.01,
              range: true,
              help: "Assumed annual cash yield, not live dividend data.",
            })}
            {numeric("annualReturnPct", "Annual total return (%)", {
              min: -20,
              max: 30,
              step: 0.1,
              range: true,
              help: "Includes dividends and price changes. Dividends are not counted twice.",
            })}
            {numeric("inflationPct", "Annual inflation (%)", {
              min: 0,
              max: 15,
              step: 0.1,
              range: true,
            })}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3 text-sm">
              <input
                type="checkbox"
                checked={draft.crashAtRetirement}
                onChange={(event) =>
                  update("crashAtRetirement", event.target.checked)
                }
                className="mt-1 size-4 accent-[var(--primary)]"
              />
              <span className="space-y-1">
                <span className="flex items-center gap-2 font-medium">
                  <ShieldAlert className="size-4 text-warning" />
                  35% drop at retirement
                </span>
                <span className="block text-xs text-muted-foreground">
                  One shock before the first retirement withdrawal. Regular
                  returns resume afterward.
                </span>
              </span>
            </label>
          </SectionCard>
        </div>
      </div>
      <details className="rounded-2xl border border-border bg-card">
        <summary className="cursor-pointer px-5 py-4 font-heading text-sm font-semibold">
          Refine your plan · healthcare, mortgage, and other income
        </summary>
        <div className="grid gap-6 px-5 pb-5 md:grid-cols-2 lg:grid-cols-3">
          {amount(
            "monthlyHealthcareMinor",
            "Monthly healthcare",
            "Today’s money. Rises 2 percentage points faster than inflation.",
          )}
          {amount(
            "monthlyMortgageMinor",
            "Monthly mortgage",
            "Fixed payment; stops at the payoff age. Exclude this from living costs.",
          )}
          {numeric("mortgageEndAge", "Mortgage paid off at age", {
            min: 18,
            max: 110,
          })}
          {amount(
            "monthlyOtherIncomeMinor",
            "Other monthly income",
            "For example, a pension. Available only after retirement and the start age below.",
          )}
          {numeric("otherIncomeStartAge", "Other income starts at age", {
            min: 18,
            max: 110,
          })}
          <label className="flex items-start gap-3 pt-7 text-sm">
            <input
              type="checkbox"
              checked={draft.otherIncomeInflates}
              onChange={(event) =>
                update("otherIncomeInflates", event.target.checked)
              }
              className="mt-1 size-4 accent-[var(--primary)]"
            />
            <span>
              Other income rises with inflation
              <span className="mt-1 block text-xs text-muted-foreground">
                When checked, enter today’s money. Otherwise enter the fixed
                future monthly payment.
              </span>
            </span>
          </label>
        </div>
      </details>
      {result && plan && (
        <YearlyMath
          plan={plan}
          result={result}
          currency={currency}
          todayMoney={todayMoney}
          startMonth={startMonth}
        />
      )}
      <SectionCard
        title="Saved freedom plans"
        description="Save every assumption, including the starting balance. Load a plan to compare it with another possibility."
      >
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <div className="w-full max-w-xs space-y-2">
            <Label htmlFor="freedom-plan-name">Plan name</Label>
            <Input
              id="freedom-plan-name"
              maxLength={100}
              value={scenarioName}
              onChange={(event) => setScenarioName(event.target.value)}
              placeholder="e.g. Retire at 55"
            />
          </div>
          <Button
            onClick={save}
            disabled={saving || !plan || !scenarioName.trim()}
          >
            <Save />
            {saving ? "Saving…" : "Save plan"}
          </Button>
        </div>
        {scenariosUnavailable ? (
          <p role="alert" className="text-sm text-warning">
            Saved plans could not be loaded. Refresh to try again.
          </p>
        ) : scenarios.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved freedom plans yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {scenarios.map((scenario) => (
              <li
                key={scenario.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">
                    {scenario.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Retire at {scenario.plan.retirementAge} ·{" "}
                    {scenario.plan.annualReturnPct}% return ·{" "}
                    {scenario.currency}
                    {scenario.currency !== currency
                      ? " · different currency"
                      : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={scenario.currency !== currency}
                  onClick={() => {
                    setDraft(scenario.plan);
                    toast.success(`Loaded ${scenario.name}`);
                  }}
                >
                  Load plan
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onClick={() =>
                    startSaving(async () => {
                      try {
                        await deleteFreedomScenario(scenario.id);
                        toast.success("Freedom plan deleted");
                      } catch {
                        toast.error("Couldn't delete the plan.");
                      }
                    })
                  }
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <p className="text-xs leading-relaxed text-muted-foreground">
        An estimate, not a forecast. Constant return and yield; annual inflation
        adjustments; surplus income reinvested. Taxes, fees, changing dividend
        policies, and market volatility beyond the optional crash are not
        modeled. A plan that lasts through the selected age is not a promise
        that it lasts forever. Dates are approximate because ages are entered in
        whole years.
      </p>
    </div>
  );
}
