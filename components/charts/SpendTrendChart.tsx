"use client"

import * as React from "react"
import { Area, AreaChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts"

import {
  CHART_SEMANTIC,
  ChartFrame,
  ThemedTooltip,
  axisDefaults,
  compactCurrency,
  gridDefaults,
} from "@/components/charts/chart-theme"

export type SpendTrendDatum = {
  /** Period label (already formatted, e.g. "Mar 2026"). */
  label: string
  /** Spend in MAJOR units. */
  spend: number
  /** Income in MAJOR units. */
  income: number
}

export type SpendTrendChartProps = {
  data: SpendTrendDatum[]
  /** ISO 4217 currency for formatting (serializable). */
  currency: string
  height?: number
}

/**
 * Spend-vs-income trend (presentational): two toned areas. Income uses the
 * positive token, spend uses the negative token (meaning carried by the legend
 * label too, never color alone).
 */
export function SpendTrendChart({ data, currency, height = 300 }: SpendTrendChartProps) {
  const full = React.useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency]
  )

  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        No spending trend yet
      </div>
    )
  }

  return (
    <ChartFrame height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="trend-income" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_SEMANTIC.positive} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CHART_SEMANTIC.positive} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="trend-spend" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_SEMANTIC.negative} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CHART_SEMANTIC.negative} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...gridDefaults} />
        <XAxis dataKey="label" {...axisDefaults} minTickGap={24} />
        <YAxis
          {...axisDefaults}
          width={64}
          tickFormatter={(v) => compactCurrency(Number(v), currency)}
        />
        <Tooltip
          content={<ThemedTooltip valueFormatter={(v) => full.format(Number(v))} />}
        />
        <Legend
          iconType="plainline"
          wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }}
        />
        <Area
          type="monotone"
          dataKey="income"
          name="Income"
          stroke={CHART_SEMANTIC.positive}
          strokeWidth={2}
          fill="url(#trend-income)"
          isAnimationActive={false}
          dot={false}
        />
        <Area
          type="monotone"
          dataKey="spend"
          name="Spend"
          stroke={CHART_SEMANTIC.negative}
          strokeWidth={2}
          fill="url(#trend-spend)"
          isAnimationActive={false}
          dot={false}
        />
      </AreaChart>
    </ChartFrame>
  )
}
