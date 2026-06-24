import * as React from "react"

import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

export type CardSkeletonProps = {
  /** Show a sparkline placeholder (mirrors a StatCard). Default true. */
  withSparkline?: boolean
  className?: string
}

/**
 * Loading placeholder that mirrors a StatCard's layout (DESIGN_SYSTEM §5:
 * skeletons mirror final layout, never spinners-only).
 */
export function CardSkeleton({
  withSparkline = true,
  className,
}: CardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border bg-card p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-5 w-12 rounded-md" />
      </div>
      <div className="flex items-end justify-between gap-3">
        <Skeleton className="h-9 w-36" />
        {withSparkline && <Skeleton className="h-10 w-24 rounded-md" />}
      </div>
    </div>
  )
}

export type CardSkeletonGridProps = {
  /** How many card skeletons to render. Default 4. */
  count?: number
  className?: string
}

/** Convenience grid of StatCard skeletons for a KPI row. */
export function CardSkeletonGrid({
  count = 4,
  className,
}: CardSkeletonGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4",
        className
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}
