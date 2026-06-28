"use client"

import * as React from "react"
import { ResponsiveContainer } from "recharts"

import { cn } from "@/lib/utils"
import { chartColor } from "./chart-tokens"

/**
 * Client chart wrappers (DESIGN_SYSTEM §5/§6): a sized <ChartFrame> and a
 * <ThemedTooltip>. The pure tokens/formatters live in ./chart-tokens (server-safe)
 * and are re-exported here so existing `@/components/charts/chart-theme` imports
 * keep working.
 */
export * from "./chart-tokens"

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
 * Dark, hairline-bordered chart tooltip showing full formatted values. Pass as the
 * `content` prop of recharts' <Tooltip>:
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
          <div key={item.dataKey ?? i} className="flex items-center justify-between gap-4">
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
