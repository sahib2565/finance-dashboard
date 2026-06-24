"use client"

import * as React from "react"
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import {
  CHART_SEMANTIC,
  ChartFrame,
  ThemedTooltip,
  axisDefaults,
  compactCurrency,
  gridDefaults,
} from "@/components/charts/chart-theme"

export type ProjectionDatum = {
  /** Year label (e.g. "Y5"). */
  label: string
  /** Projected portfolio value in MAJOR units. */
  value: number
  /** Cumulative contributed amount in MAJOR units. */
  contributed: number
}

export type ProjectionChartProps = {
  data: ProjectionDatum[]
  /** ISO 4217 currency for formatting (serializable). */
  currency: string
  height?: number
}

/**
 * Projection curve (presentational): a value line over a contributed-capital
 * area, so the growth wedge (value − contributions) reads at a glance.
 */
export function ProjectionChart({ data, currency, height = 320 }: ProjectionChartProps) {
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
        Adjust the inputs to see a projection
      </div>
    )
  }

  return (
    <ChartFrame height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="proj-contributed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_SEMANTIC.info} stopOpacity={0.25} />
            <stop offset="100%" stopColor={CHART_SEMANTIC.info} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...gridDefaults} />
        <XAxis dataKey="label" {...axisDefaults} minTickGap={20} />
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
          dataKey="contributed"
          name="Contributed"
          stroke={CHART_SEMANTIC.info}
          strokeWidth={1.5}
          fill="url(#proj-contributed)"
          isAnimationActive={false}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="value"
          name="Projected value"
          stroke={CHART_SEMANTIC.positive}
          strokeWidth={2.25}
          isAnimationActive={false}
          dot={false}
        />
      </ComposedChart>
    </ChartFrame>
  )
}
