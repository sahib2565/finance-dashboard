import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export type EmptyStateProps = {
  /** Optional lucide icon shown in a subtle badge. */
  icon?: LucideIcon
  /** Short title, e.g. "No transactions yet". */
  title: React.ReactNode
  /** One-line prompt describing the next step. */
  description?: React.ReactNode
  /** Optional CTA (e.g. an "Import transactions" button). */
  action?: React.ReactNode
  className?: string
}

/**
 * Empty state (DESIGN_SYSTEM §5): a short prompt + a CTA, not a dead end.
 * Centered within its container; pair with a SectionCard or page region.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border px-6 py-12 text-center",
        className
      )}
    >
      {Icon && (
        <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="space-y-1">
        <p className="font-heading text-[15px] font-semibold text-foreground">
          {title}
        </p>
        {description != null && (
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action != null && <div className="mt-1">{action}</div>}
    </div>
  )
}
