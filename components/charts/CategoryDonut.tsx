"use client"

import * as React from "react"
import { Cell, Pie, PieChart, Tooltip } from "recharts"

import { ChartFrame, ThemedTooltip, chartColor } from "@/components/charts/chart-theme"

export type CategoryDonutDatum = {
  /** Category display name. */
  name: string
  /** Value in MAJOR units (already converted by the page). */
  value: number
  /** Optional explicit color; falls back to the categorical palette by index. */
  color?: string | null
  /** Preformatted currency string for the tooltip (e.g. "€1,204.50"). */
  formatted: string
  /** Share 0..1 for the tooltip. */
  pct: number
}

export type CategoryDonutProps = {
  data: CategoryDonutDatum[]
  height?: number
  /** Centerpiece label rendered in the donut hole (e.g. total). */
  centerLabel?: React.ReactNode
  centerSub?: React.ReactNode
}

/**
 * Category breakdown donut (presentational). Receives major-unit values + a
 * preformatted string per slice; the page does all money formatting.
 */
export function CategoryDonut({ data, height = 280, centerLabel, centerSub }: CategoryDonutProps) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        No category data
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
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={1.5}
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={d.name} fill={d.color ?? chartColor(i)} />
            ))}
          </Pie>
          <Tooltip
            content={
              <ThemedTooltip
                valueFormatter={(_v, item) => {
                  const p = item.payload as CategoryDonutDatum | undefined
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
