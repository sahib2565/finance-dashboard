"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function PeriodPicker({ months, mode, value, currentYear }: {
  months: string[]; mode: "month" | "year"; value: string; currentYear: number
}) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const [pending, startTransition] = React.useTransition()
  const years = [...new Set([...months.map(m => m.slice(0, 4)), String(currentYear), String(currentYear + 1), value.slice(0, 4)])].sort().reverse()
  const periods = mode === "year" ? years : [...new Set([...months, value])].sort().reverse()
  const labels = Object.fromEntries(periods.map(p => [p, mode === "year" ? p : new Date(Number(p.slice(0, 4)), Number(p.slice(5)) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })]))

  function navigate(nextMode: "month" | "year", nextValue: string) {
    const params = new URLSearchParams(search.toString())
    params.delete("month")
    params.delete("year")
    params.set(nextMode, nextValue)
    startTransition(() => router.push(`${pathname}?${params}`))
  }

  return (
    <div className="flex flex-wrap gap-2" aria-busy={pending}>
      <Select items={{ month: "Monthly", year: "Yearly" }} value={mode} disabled={pending}
        onValueChange={v => {
          if (v === "year") navigate("year", value.slice(0, 4))
          if (v === "month") navigate("month", months.find(m => m.startsWith(value.slice(0, 4))) ?? `${value.slice(0, 4)}-01`)
        }}>
        <SelectTrigger aria-label="Spending view" className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="month">Monthly</SelectItem><SelectItem value="year">Yearly</SelectItem></SelectContent>
      </Select>
      <Select items={labels} value={value} disabled={pending} onValueChange={v => { if (v) navigate(mode, String(v)) }}>
        <SelectTrigger aria-label={mode === "year" ? "Spending year" : "Spending month"} className="w-44"><SelectValue /></SelectTrigger>
        <SelectContent>{periods.map(p => <SelectItem key={p} value={p}>{labels[p]}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}
