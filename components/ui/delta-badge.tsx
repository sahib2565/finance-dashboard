import * as React from "react"
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"

import { cn } from "@/lib/utils"

export type DeltaBadgeProps = {
  /** Preformatted delta string, e.g. "+2.4%" or "-$1,204" (no formatting here). */
  value: string
  /** Whether the change is financially positive (up). */
  positive: boolean
  /** Treat as a neutral/no-change delta (gray, dash icon). Overrides `positive`. */
  neutral?: boolean
  /** Optional accessible label prefix, e.g. "vs last month". */
  srLabel?: string
  className?: string
}

/**
 * Direction chip for KPI deltas. Meaning is carried by BOTH an arrow icon and a
 * sign in the value — never by color alone (DESIGN_SYSTEM §8). Presentational:
 * accepts an already-formatted string; does no math or money formatting.
 */
export function DeltaBadge({
  value,
  positive,
  neutral = false,
  srLabel,
  className,
}: DeltaBadgeProps) {
  const Icon = neutral ? Minus : positive ? ArrowUpRight : ArrowDownRight
  const directionLabel = neutral
    ? "no change"
    : positive
      ? "increase"
      : "decrease"

  return (
    <span
      className={cn(
        "inline-flex h-5 w-fit shrink-0 items-center gap-0.5 rounded-md px-1.5 text-xs font-medium tabular",
        neutral
          ? "bg-muted text-muted-foreground"
          : positive
            ? "bg-positive/12 text-positive"
            : "bg-negative/12 text-negative",
        className
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      <span>{value}</span>
      <span className="sr-only">
        {srLabel ? `${srLabel}: ` : ""}
        {directionLabel}
      </span>
    </span>
  )
}
