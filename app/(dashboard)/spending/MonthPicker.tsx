"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function monthLabel(m: string): string {
  const [y, mm] = m.split("-")
  const d = new Date(Number(y), Number(mm) - 1, 1)
  if (Number.isNaN(d.getTime())) return m
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" })
}

/** Drives the ?month= query param; the server page re-renders category/merchant sections. */
export function MonthPicker({ months, value }: { months: string[]; value: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [, startTransition] = React.useTransition()

  // Base UI SelectValue renders labels from this map.
  const items = React.useMemo(
    () => Object.fromEntries(months.map((m) => [m, monthLabel(m)])),
    [months]
  )

  if (months.length === 0) return null

  function onChange(next: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.set("month", next)
    startTransition(() => router.push(`${pathname}?${params.toString()}`))
  }

  return (
    <Select items={items} value={value} onValueChange={(v) => onChange(String(v))}>
      <SelectTrigger size="sm" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.map((m) => (
          <SelectItem key={m} value={m}>
            {monthLabel(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
