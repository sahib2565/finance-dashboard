"use client"

import * as React from "react"
import { TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

export type ErrorStateProps = {
  /** Short title, e.g. "Couldn't load portfolio". */
  title?: React.ReactNode
  /** A human-readable description of what went wrong / what to try. */
  description?: React.ReactNode
  /** Optional retry handler; renders a "Try again" button when provided. */
  onRetry?: () => void
  /** Override the retry button label. */
  retryLabel?: string
  /** Optional extra action (e.g. a "Contact support" link). */
  action?: React.ReactNode
  className?: string
}

/**
 * Error state (DESIGN_SYSTEM §5): clear cause + a recovery path. Uses the
 * warning palette for the icon (meaning is also carried by the icon + text,
 * never color alone, §8).
 */
export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this section. Please try again.",
  onRetry,
  retryLabel = "Try again",
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-border px-6 py-12 text-center",
        className
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-xl bg-warning/12 text-warning">
        <TriangleAlert className="size-5" aria-hidden="true" />
      </span>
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
      {(onRetry || action) && (
        <div className="mt-1 flex items-center gap-2">
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  )
}
