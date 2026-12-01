"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CHART_SEMANTIC,
  ChartFrame,
  ThemedTooltip,
  axisDefaults,
  compactCurrency,
  gridDefaults,
} from "./chart-theme";
import {
  freedomMonthLabel,
  type FreedomPlan,
  type FreedomResult,
} from "@/lib/freedom-date";

export function FreedomDateChart({
  plan,
  result,
  currency,
  startMonth,
  todayMoney,
  view,
}: {
  plan: FreedomPlan;
  result: FreedomResult;
  currency: string;
  startMonth: string;
  todayMoney: boolean;
  view: "income" | "balance";
}) {
  const fmt = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });
  const data = result.months.map((point) => {
    const divisor = todayMoney ? point.inflationFactor : 1;
    return {
      age: point.age,
      value: (point.openingMinor - point.crashLossMinor) / divisor / 100,
      spending: point.spendingMinor / divisor / 100,
      dividends: point.dividendsMinor / divisor / 100,
      other: point.otherIncomeMinor / divisor / 100,
      sold: point.soldMinor / divisor / 100,
    };
  });
  const finalFactor =
    (1 + plan.inflationPct / 100) ** (plan.endAge - plan.currentAge);
  const last = data[data.length - 1];
  // The endpoint is a balance, not an extra simulated month of income/spending.
  const chartData =
    view === "balance"
      ? [
          ...data,
          {
            ...last,
            age: plan.endAge,
            value:
              result.finalValueMinor / (todayMoney ? finalFactor : 1) / 100,
          },
        ]
      : data;

  return (
    <ChartFrame height={360}>
      <ComposedChart
        data={chartData}
        margin={{ top: 24, right: 12, bottom: 4, left: 4 }}
        accessibilityLayer
      >
        <CartesianGrid {...gridDefaults} />
        <XAxis
          {...axisDefaults}
          type="number"
          dataKey="age"
          domain={[plan.currentAge, plan.endAge]}
          tickCount={7}
          tickFormatter={(value) => `${Math.round(value)}`}
        />
        <YAxis
          {...axisDefaults}
          width={76}
          tickFormatter={(value) => compactCurrency(Number(value), currency)}
        />
        <Tooltip
          content={
            <ThemedTooltip
              valueFormatter={(value) => fmt.format(Number(value))}
              labelFormatter={(value) => {
                const month = Math.round(
                  (Number(value) - plan.currentAge) * 12,
                );
                return `${freedomMonthLabel(startMonth, month)} · age ${(plan.currentAge + month / 12).toFixed(1)}`;
              }}
            />
          }
        />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
        <ReferenceLine
          x={plan.retirementAge}
          stroke="var(--text-muted)"
          strokeDasharray="4 4"
          label={{
            value: "Retire",
            fill: "var(--text-muted)",
            position: "insideTopRight",
            fontSize: 12,
          }}
        />
        {result.firstShortfallMonth !== null && (
          <ReferenceLine
            x={plan.currentAge + result.firstShortfallMonth / 12}
            stroke={CHART_SEMANTIC.negative}
            strokeDasharray="4 4"
            label={{
              value: "Shortfall",
              fill: CHART_SEMANTIC.negative,
              position: "insideTopLeft",
              fontSize: 12,
            }}
          />
        )}
        {view === "balance" ? (
          <Area
            type="monotone"
            dataKey="value"
            name="Portfolio value"
            stroke={CHART_SEMANTIC.info}
            fill={CHART_SEMANTIC.info}
            fillOpacity={0.12}
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
        ) : (
          <>
            <Area
              type="monotone"
              dataKey="dividends"
              name="Dividends / month"
              stroke={CHART_SEMANTIC.positive}
              fill={CHART_SEMANTIC.positive}
              fillOpacity={0.12}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="stepAfter"
              dataKey="spending"
              name="Spending / month"
              stroke={CHART_SEMANTIC.warning}
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
            {plan.monthlyOtherIncomeMinor > 0 && (
              <Line
                type="stepAfter"
                dataKey="other"
                name="Other income / month"
                stroke={CHART_SEMANTIC.info}
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              type="monotone"
              dataKey="sold"
              name="Shares sold / month"
              stroke={CHART_SEMANTIC.negative}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
          </>
        )}
      </ComposedChart>
    </ChartFrame>
  );
}
