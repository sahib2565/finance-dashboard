"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { NAV } from "@/components/shell/nav"

/** Resolve the current section title from the path (exact for "/", else longest prefix). */
function titleForPath(pathname: string): string {
  let title: string | undefined
  for (const item of NAV) {
    if (item.href === "/") {
      if (pathname === "/") title = item.title
    } else if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
      title = item.title
    }
  }
  return title ?? "Finance"
}

export type TopbarProps = {
  /** Optional override for the title; defaults to the current section. */
  title?: React.ReactNode
  /** Optional right-aligned global actions (refresh prices, date range, etc.). */
  children?: React.ReactNode
  className?: string
}

/**
 * Slim sticky top bar (docs/DESIGN_SYSTEM.md §5): sidebar toggle + the current
 * section title on the left, optional global actions on the right.
 */
export function Topbar({ title, children, className }: TopbarProps) {
  const pathname = usePathname()
  const resolved = title ?? titleForPath(pathname)

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-14 shrink-0 items-center gap-1 border-b border-border bg-background/80 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/60",
        className
      )}
    >
      <SidebarTrigger className="-ml-1.5 size-9" />
      <Separator orientation="vertical" className="mx-1.5 data-vertical:h-5" />
      <h1 className="truncate text-base font-semibold tracking-tight">{resolved}</h1>
      {children != null && (
        <div className="ml-auto flex items-center gap-2">{children}</div>
      )}
    </header>
  )
}
