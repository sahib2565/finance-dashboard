import * as React from "react"

import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

export type TableSkeletonProps = {
  /** Number of body rows. Default 6. */
  rows?: number
  /** Number of columns. Default 4. */
  columns?: number
  /** Render a header row. Default true. */
  withHeader?: boolean
  className?: string
}

/**
 * Loading placeholder mirroring a data table (DESIGN_SYSTEM §5). The last
 * column right-aligns to echo numeric columns; rows have a hairline divider.
 */
export function TableSkeleton({
  rows = 6,
  columns = 4,
  withHeader = true,
  className,
}: TableSkeletonProps) {
  const cols = Math.max(1, columns)

  return (
    <div
      aria-hidden="true"
      className={cn("w-full overflow-hidden", className)}
    >
      {withHeader && (
        <div
          className="flex items-center gap-4 border-b border-border px-4 py-3"
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              className={cn("flex-1", c === cols - 1 && "flex justify-end")}
            >
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      )}
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className={cn("flex-1", c === cols - 1 && "flex justify-end")}
              >
                <Skeleton
                  className={cn(
                    "h-4",
                    c === 0 ? "w-32" : c === cols - 1 ? "w-20" : "w-24"
                  )}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
