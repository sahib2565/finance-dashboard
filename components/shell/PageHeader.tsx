import * as React from "react"

import { cn } from "@/lib/utils"

export type PageHeaderProps = {
  /** H1 page title (dramatic hierarchy, §3). */
  title: React.ReactNode
  /** Optional supporting copy in secondary text. */
  description?: React.ReactNode
  /** Optional eyebrow/label above the title (e.g. a section name). */
  eyebrow?: React.ReactNode
  /** Optional right-aligned actions (buttons, range pickers, …). */
  actions?: React.ReactNode
  className?: string
}

/**
 * Page-level header rendered at the top of a page's content area: title +
 * description on the left, an actions row on the right (see DESIGN_SYSTEM §3/§5).
 * Wraps responsively — actions drop below the title on narrow screens.
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow != null && (
          <p className="text-xs font-medium tracking-wide text-text-muted uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {description != null && (
          <p className="max-w-2xl text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions != null && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  )
}
