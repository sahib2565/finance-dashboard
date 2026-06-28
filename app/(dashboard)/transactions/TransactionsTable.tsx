"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import { toast } from "sonner"

import { setTransactionCategory } from "@/app/actions/transactions"
import type { CategoryView, TransactionView } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const UNCATEGORIZED = "__none__"

export type TransactionsTableProps = {
  rows: TransactionView[]
  categories: CategoryView[]
  total: number
  page: number
  pageSize: number
  currency: string
  initialSearch: string
}

function useMoney(currency: string) {
  const nf = React.useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency]
  )
  return React.useCallback((minor: number) => nf.format(minor / 100), [nf])
}

function dateLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
}

export function TransactionsTable({
  rows,
  categories,
  total,
  page,
  pageSize,
  currency,
  initialSearch,
}: TransactionsTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const fmt = useMoney(currency)
  const [isPending, startTransition] = React.useTransition()
  const [search, setSearch] = React.useState(initialSearch)
  // Track in-flight categoryId per row so the Select reflects optimistic state.
  const [pendingCat, setPendingCat] = React.useState<Record<string, string | null>>({})

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  function pushParams(next: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(next)) {
      if (v == null || v === "") params.delete(k)
      else params.set(k, v)
    }
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`)
    })
  }

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    pushParams({ search: search.trim() || null, page: "1" })
  }

  function goToPage(p: number) {
    pushParams({ page: String(p) })
  }

  function onRecategorize(row: TransactionView, value: string) {
    const categoryId = value === UNCATEGORIZED ? null : value
    setPendingCat((m) => ({ ...m, [row.id]: categoryId }))
    startTransition(async () => {
      try {
        await setTransactionCategory(row.id, categoryId)
        toast.success("Category updated")
        router.refresh()
      } catch {
        toast.error("Couldn't update the category.")
        setPendingCat((m) => {
          const next = { ...m }
          delete next[row.id]
          return next
        })
      }
    })
  }

  function currentCatValue(row: TransactionView): string {
    const pending = pendingCat[row.id]
    if (pending !== undefined) return pending ?? UNCATEGORIZED
    return row.categoryId ?? UNCATEGORIZED
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSearchSubmit} className="flex items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description…"
            className="pl-8"
          />
        </div>
        <Button type="submit" variant="outline" size="sm" disabled={isPending}>
          Search
        </Button>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Account</TableHead>
            <TableHead className="w-52">Category</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isCredit = row.type === "credit"
            return (
              <TableRow key={row.id}>
                <TableCell className="text-muted-foreground tabular">
                  {dateLabel(row.txnDate)}
                </TableCell>
                <TableCell className="max-w-[22rem] font-medium text-foreground">
                  <span className="flex items-center gap-2">
                    <span className="truncate">{row.description}</span>
                    {!row.isPersonal && (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        Family
                      </Badge>
                    )}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.account ?? "—"}
                </TableCell>
                <TableCell>
                  {row.categoryLocked ? (
                    <Badge variant="outline" className="gap-1">
                      {row.categoryName ?? "Locked"}
                    </Badge>
                  ) : (
                    <Select
                      value={currentCatValue(row)}
                      onValueChange={(v) => onRecategorize(row, String(v))}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue placeholder="Uncategorized" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNCATEGORIZED}>Uncategorized</SelectItem>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                <TableCell
                  className={
                    "text-right tabular font-medium " +
                    (isCredit ? "text-positive" : "text-foreground")
                  }
                >
                  {isCredit ? "+" : "−"}
                  {fmt(Math.abs(row.amountMinor))}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between gap-4 px-1 text-sm text-muted-foreground">
        <span className="tabular">
          {total === 0
            ? "No transactions"
            : `Page ${page} of ${totalPages} · ${total} total`}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isPending}
            onClick={() => goToPage(page - 1)}
          >
            <ChevronLeft />
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || isPending}
            onClick={() => goToPage(page + 1)}
          >
            Next
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  )
}
