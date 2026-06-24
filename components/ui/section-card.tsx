import * as React from "react"

import { cn } from "@/lib/utils"

export type SectionCardProps = {
  /** Card title (H3, §3). */
  title?: React.ReactNode
  /** Optional supporting copy under the title. */
  description?: React.ReactNode
  /** Optional right-aligned action slot (button, tabs, range picker). */
  action?: React.ReactNode
  /** Card body. */
  children?: React.ReactNode
  /** Remove the default inner padding on the body (e.g. for full-bleed tables). */
  noBodyPadding?: boolean
  className?: string
  /** Extra classes for the body wrapper. */
  contentClassName?: string
}

/**
 * Titled panel (DESIGN_SYSTEM §5): surface-elevated, hairline border, soft
 * radius, generous padding, with a title row + optional action on the right.
 * Presentational container — composes any content.
 */
export function SectionCard({
  title,
  description,
  action,
  children,
  noBodyPadding = false,
  className,
  contentClassName,
}: SectionCardProps) {
  const hasHeader = title != null || description != null || action != null

  return (
    <section
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground",
        className
      )}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 space-y-0.5">
            {title != null && (
              <h3 className="font-heading text-[15px] leading-snug font-semibold text-foreground">
                {title}
              </h3>
            )}
            {description != null && (
              <p className="text-sm text-muted-foreground">{description}</p>
            )}
          </div>
          {action != null && (
            <div className="flex shrink-0 items-center gap-2">{action}</div>
          )}
        </div>
      )}
      <div
        className={cn(
          !noBodyPadding && "px-5 pb-5",
          !noBodyPadding && !hasHeader && "pt-5",
          contentClassName
        )}
      >
        {children}
      </div>
    </section>
  )
}
