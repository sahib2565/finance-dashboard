"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { refreshPrices } from "@/app/actions/portfolio"
import { Button } from "@/components/ui/button"

/**
 * Client action button: calls refreshPrices() inside a transition, toasts the
 * result, and refreshes the route so the server component re-fetches valuations.
 */
export function RefreshPricesButton() {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()

  function onClick() {
    startTransition(async () => {
      try {
        const { updated } = await refreshPrices()
        toast.success(
          updated > 0
            ? `Refreshed ${updated} ${updated === 1 ? "price" : "prices"}`
            : "Prices are already up to date"
        )
        router.refresh()
      } catch {
        toast.error("Couldn't refresh prices. Please try again.")
      }
    })
  }

  return (
    <Button variant="outline" size="sm" onClick={onClick} disabled={isPending}>
      <RefreshCw className={isPending ? "animate-spin" : undefined} />
      {isPending ? "Refreshing…" : "Refresh prices"}
    </Button>
  )
}
