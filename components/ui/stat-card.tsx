"use client"

import * as React from "react"
import { Area, AreaChart, ResponsiveContainer } from "recharts"

import { cn } from "@/lib/utils"
import { DeltaBadge } from "@/components/ui/delta-badge"

export type StatCardProps = {
  /** Muted eyebrow label, e.g. "Net worth". */
  label: React.ReactNode
  /** Preformatted value string (e.g. "$128,402.55"). No formatting happens here. */
  value: string
  /** Optional preformatted delta + direction. */
  delta?: { value: string; positive: boolean; neutral?: boolean; srLabel?: string }
  /** Optional sparkline series (raw numbers); color follows the delta direction. */
  sparkline?: number[]
  /** Optional small text under the value (e.g. "as of Jun 23"). */
  footnote?: React.ReactNode
  className?: string
}

/**
 * KPI card — the dashboard's signature element (DESIGN_SYSTEM §5):
 * surface-elevated panel, eyebrow label, big tabular value, delta chip, and an
 * optional sparkline. Presentational only — receives preformatted strings and
 * raw sparkline numbers; never imports money/server modules.
 */
export function StatCard({
  label,
  value,
  delta,
  sparkline,
  footnote,
  className,
}: StatCardProps) {
  const hasSpark = Array.isArray(sparkline) && sparkline.length > 1
  // Sparkline color tracks the delta direction; defaults to the accent.
  const sparkColor = delta
    ? delta.neutral
      ? "var(--text-muted)"
      : delta.positive
        ? "var(--positive)"
        : "var(--negative)"
    : "var(--primary)"
  const gradientId = React.useId()

  const data = React.useMemo(
    () => (hasSpark ? sparkline!.map((v, i) => ({ i, v })) : []),
    [hasSpark, sparkline]
  )

  return (
    <div
      className={cn(
        "group/stat relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card p-5 text-card-foreground transition-colors hover:border-border-strong",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        {delta && (
          <DeltaBadge
            value={delta.value}
            positive={delta.positive}
            neutral={delta.neutral}
            srLabel={delta.srLabel}
          />
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <p className="font-heading text-3xl leading-none font-bold tracking-tight tabular sm:text-[2.5rem]">
          {value}
        </p>
        {hasSpark && (
          <div
            className="h-10 w-24 shrink-0 self-end"
            aria-hidden="true"
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sparkColor} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={sparkColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={sparkColor}
                  strokeWidth={1.75}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={false}
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {footnote != null && (
        <p className="text-xs text-text-muted">{footnote}</p>
      )}
    </div>
  )
}
