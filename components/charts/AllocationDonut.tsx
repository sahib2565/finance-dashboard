"use client"

import * as React from "react"
import { Cell, Pie, PieChart, Tooltip } from "recharts"

import { ChartFrame, ThemedTooltip, chartColor } from "@/components/charts/chart-theme"

export type AllocationDonutDatum = {
  /** Slice label (e.g. ticker or asset class). */
  label: string
  /** Value in MAJOR units. */
  value: number
  /** Preformatted currency string for the tooltip. */
  formatted: string
  /** Share 0..1. */
  pct: number
}

export type AllocationDonutProps = {
  data: AllocationDonutDatum[]
  height?: number
  centerLabel?: React.ReactNode
  centerSub?: React.ReactNode
}

/**
 * Portfolio allocation donut (presentational). Mirror of CategoryDonut keyed by
 * `label`, used for holdings allocation.
 */
export function AllocationDonut({ data, height = 280, centerLabel, centerSub }: AllocationDonutProps) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        No holdings to allocate
      </div>
    )
  }

  return (
    <div className="relative">
      <ChartFrame height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={1.5}
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={d.label} fill={chartColor(i)} />
            ))}
          </Pie>
          <Tooltip
            content={
              <ThemedTooltip
                valueFormatter={(_v, item) => {
                  const p = item.payload as AllocationDonutDatum | undefined
                  return p?.formatted ?? String(_v)
                }}
              />
            }
          />
        </PieChart>
      </ChartFrame>
      {(centerLabel != null || centerSub != null) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerLabel != null && (
            <span className="font-heading text-xl font-bold tabular text-foreground">
              {centerLabel}
            </span>
          )}
          {centerSub != null && (
            <span className="text-xs text-muted-foreground">{centerSub}</span>
          )}
        </div>
      )}
    </div>
  )
}
