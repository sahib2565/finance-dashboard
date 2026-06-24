"use client"

import * as React from "react"
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts"

import {
  ChartFrame,
  ThemedTooltip,
  axisDefaults,
  compactCurrency,
  gridDefaults,
} from "@/components/charts/chart-theme"

export type NetWorthDatum = {
  /** Display label for the x-axis (already formatted, e.g. "Jun 23"). */
  label: string
  /** Net worth in MAJOR units. */
  value: number
}

export type NetWorthChartProps = {
  data: NetWorthDatum[]
  /** ISO 4217 currency for axis/tooltip formatting (e.g. "EUR"). Serializable — no function props. */
  currency: string
  height?: number
}

/**
 * Net-worth-over-time area chart (presentational). Receives major-unit points +
 * a currency string and formats axes/tooltip itself (function props can't cross
 * the RSC boundary). Tooltip uses full currency; the Y axis uses compact.
 */
export function NetWorthChart({ data, currency, height = 300 }: NetWorthChartProps) {
  const full = React.useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency]
  )

  if (!data || data.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        Not enough history to chart net worth yet
      </div>
    )
  }

  return (
    <ChartFrame height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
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
        <Area
          type="monotone"
          dataKey="value"
          name="Net worth"
          stroke="var(--primary)"
          strokeWidth={2}
          fill="url(#nw-fill)"
          isAnimationActive={false}
          dot={false}
        />
      </AreaChart>
    </ChartFrame>
  )
}
