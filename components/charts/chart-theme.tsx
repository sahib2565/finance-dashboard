"use client"

import * as React from "react"
import { ResponsiveContainer } from "recharts"

import { cn } from "@/lib/utils"

/**
 * Shared chart theming (DESIGN_SYSTEM §2/§6). The Data-Viz agent themes every
 * chart from here: the categorical palette, compact currency tick formatting,
 * a sized <ChartFrame> wrapper, and a <ThemedTooltip>. No server imports.
 *
 * NOTE: This is the ONLY place in components/** allowed to name raw hex —
 * recharts needs concrete color strings for SVG fill/stroke. Where possible we
 * reference CSS vars (e.g. "var(--positive)") so theme switches stay live; the
 * categorical palette is duplicated here as hex to mirror the token layer 1:1.
 */

/** Categorical palette — mirrors --chart-1..8 in app/globals.css (dark theme). */
export const CHART_COLORS = [
  "#C68A5E",
  "#7C9CBF",
  "#A3B18A",
  "#C99CB4",
  "#E0B589",
  "#8FB3A6",
  "#B0A6C9",
  "#D49A8A",
] as const

/** Semantic series colors — always use these for financial up/down. */
export const CHART_SEMANTIC = {
  positive: "var(--positive)",
  negative: "var(--negative)",
  warning: "var(--warning)",
  info: "var(--info)",
  accent: "var(--primary)",
} as const

/** Theme tokens consumed by axes/grid/tooltip, read from CSS vars. */
export const CHART_THEME = {
  grid: "var(--border)",
  axis: "var(--text-muted)",
  axisLine: "var(--border)",
  tooltipBg: "var(--popover)",
  tooltipBorder: "var(--border)",
  tooltipText: "var(--popover-foreground)",
} as const

/** Pick a categorical color by index (wraps around the palette). */
export function chartColor(index: number): string {
  return CHART_COLORS[((index % CHART_COLORS.length) + CHART_COLORS.length) % CHART_COLORS.length]
}

/**
 * Compact currency tick formatter for axes, e.g. 12345 -> "$12k", 1_250_000 ->
 * "$1.3M", -980 -> "-$980". Pure; defaults to USD with no decimals.
 */
export function compactCurrency(value: number, currency = "USD"): string {
  if (!Number.isFinite(value)) return ""
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value)
  } catch {
    // Fallback if an unknown currency code is passed.
    const sign = value < 0 ? "-" : ""
    const abs = Math.abs(value)
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`
    if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`
    return `${sign}$${Math.round(abs)}`
  }
}

/** Shared axis props — spread onto <XAxis>/<YAxis> for consistent styling. */
export const axisDefaults = {
  stroke: CHART_THEME.axis,
  tick: { fill: CHART_THEME.axis, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: CHART_THEME.axisLine },
  className: "tabular",
} as const

/** Shared grid props — spread onto <CartesianGrid>. */
export const gridDefaults = {
  stroke: CHART_THEME.grid,
  strokeDasharray: "3 3",
  vertical: false,
} as const

export type ChartFrameProps = {
  /** A single recharts chart element (e.g. <AreaChart>…</AreaChart>). */
  children: React.ReactElement
  /** Fixed pixel height; width is always responsive. Defaults to 280. */
  height?: number
  className?: string
}

/**
 * Responsive wrapper that gives a chart a consistent height and a `.tabular`
 * context so any inline numbers align. Wrap exactly one recharts chart element.
 */
export function ChartFrame({ children, height = 280, className }: ChartFrameProps) {
  return (
    <div className={cn("tabular w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

type TooltipPayloadItem = {
  name?: React.ReactNode
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export type ThemedTooltipProps = {
  /** recharts passes this; true when the tooltip is visible. */
  active?: boolean
  /** recharts series payload for the hovered point. */
  payload?: TooltipPayloadItem[]
  /** The hovered category/x value. */
  label?: React.ReactNode
  /** Format each numeric value (e.g. full currency). Defaults to String. */
  valueFormatter?: (value: number | string, item: TooltipPayloadItem) => React.ReactNode
  /** Format the header label (e.g. a date). */
  labelFormatter?: (label: React.ReactNode) => React.ReactNode
  /** Hide the small color swatch next to each row. */
  hideIndicator?: boolean
}

/**
 * Dark, hairline-bordered chart tooltip (DESIGN_SYSTEM §5/§6) showing full
 * formatted values. Pass as the `content` prop of recharts' <Tooltip>:
 *   <Tooltip content={<ThemedTooltip valueFormatter={fmtMoney} />} />
 */
export function ThemedTooltip({
  active,
  payload,
  label,
  valueFormatter,
  labelFormatter,
  hideIndicator = false,
}: ThemedTooltipProps) {
  if (!active || !payload || payload.length === 0) return null

  const fmt = valueFormatter ?? ((v: number | string) => String(v))

  return (
    <div className="min-w-32 rounded-lg border border-border bg-popover p-2.5 text-xs text-popover-foreground shadow-[var(--shadow-card)]">
      {label != null && (
        <p className="mb-1.5 font-medium text-foreground">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      )}
      <div className="flex flex-col gap-1">
        {payload.map((item, i) => (
          <div
            key={item.dataKey ?? i}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {!hideIndicator && (
                <span
                  className="size-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color ?? chartColor(i) }}
                />
              )}
              {item.name}
            </span>
            <span className="font-medium tabular text-foreground">
              {item.value != null ? fmt(item.value, item) : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
