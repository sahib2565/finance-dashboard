import * as React from "react"

import { cn } from "@/lib/utils"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

export type TopbarProps = {
  /** Page title shown at the left of the bar. */
  title?: React.ReactNode
  /** Optional right-aligned global actions (refresh prices, date range, etc.). */
  children?: React.ReactNode
  className?: string
}

/**
 * Slim sticky top bar (see docs/DESIGN_SYSTEM.md §5): sidebar toggle + page
 * title on the left, optional global actions on the right. Composed by the
 * Frontend agent inside the dashboard layout.
 */
export function Topbar({ title, children, className }: TopbarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/60",
        className
      )}
    >
      <SidebarTrigger className="-ml-1 size-9" />
      {title != null && (
        <>
          <Separator
            orientation="vertical"
            className="mr-1 ml-1 data-vertical:h-5"
          />
          <h1 className="truncate text-base font-semibold tracking-tight">
            {title}
          </h1>
        </>
      )}
      {children != null && (
        <div className="ml-auto flex items-center gap-2">{children}</div>
      )}
    </header>
  )
}
