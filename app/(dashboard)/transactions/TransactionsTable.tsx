"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Pencil, Search, User, Users } from "lucide-react"
import { toast } from "sonner"

import { setTransactionCategory, setTransactionPersonal } from "@/app/actions/transactions"
import type { CategoryView, DebtView, TransactionTotals, TransactionView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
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
import { TransactionDialog } from "./TransactionDialog"

const UNCATEGORIZED = "__none__"

export type TransactionsTableProps = {
  rows: TransactionView[]
  totals: TransactionTotals[]
  categories: CategoryView[]
  debts: DebtView[]
  total: number
  page: number
  pageSize: number
  currency: string
  initialSearch: string
}

function moneyLabel(minor: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100)
}

function dateLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
}

export function TransactionsTable({
  rows,
  totals,
  categories,
  debts,
  total,
  page,
  pageSize,
  currency,
  initialSearch,
}: TransactionsTableProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = React.useTransition()
  const [search, setSearch] = React.useState(initialSearch)
  // Track in-flight edits per row so the controls reflect optimistic state.
  const [pendingCat, setPendingCat] = React.useState<Record<string, string | null>>({})
  const [pendingPersonal, setPendingPersonal] = React.useState<Record<string, boolean>>({})

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  // Base UI SelectValue renders labels from this map (fixes the raw "__none__" display).
  const categoryItems = React.useMemo(() => {
    const items: Record<string, string> = { [UNCATEGORIZED]: "Uncategorized" }
    for (const c of categories) items[c.id] = c.name
    return items
  }, [categories])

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
    if (row.debtId) return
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

  function onTogglePersonal(row: TransactionView) {
    const next = !currentPersonal(row)
    setPendingPersonal((m) => ({ ...m, [row.id]: next }))
    startTransition(async () => {
      try {
        await setTransactionPersonal(row.id, next)
        toast.success(next ? "Counted as personal" : "Counted as family")
        router.refresh()
      } catch {
        toast.error("Couldn't update the transaction.")
        setPendingPersonal((m) => {
          const nextMap = { ...m }
          delete nextMap[row.id]
          return nextMap
        })
      }
    })
  }

  function currentCatValue(row: TransactionView): string {
    const pending = pendingCat[row.id]
    if (pending !== undefined) return pending ?? UNCATEGORIZED
    return row.categoryId ?? UNCATEGORIZED
  }

  function currentPersonal(row: TransactionView): boolean {
    return pendingPersonal[row.id] ?? row.isPersonal
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
        <TransactionDialog categories={categories} debts={debts} currency={currency} />
      </div>

      {initialSearch.trim() !== "" && (
        <section aria-label="Search totals" className="space-y-3 rounded-lg border bg-muted/30 p-4">
          <p className="text-sm text-muted-foreground">
            All {total} matching transactions for “{initialSearch}”
          </p>
          {totals.length === 0 ? (
            <p className="text-sm">No matching transactions.</p>
          ) : totals.map((summary) => (
            <div key={summary.currency} className="space-y-2">
              <p className="text-sm font-semibold">{summary.currency}</p>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Income</dt>
                  <dd className="tabular font-mono font-semibold text-positive">
                    {moneyLabel(summary.incomeMinor, summary.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Spending</dt>
                  <dd className="tabular font-mono font-semibold">
                    {moneyLabel(summary.spendingMinor, summary.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Net</dt>
                  <dd className={cn("tabular font-mono font-semibold", {
                    "text-positive": summary.netMinor > 0,
                    "text-negative": summary.netMinor < 0,
                  })}>
                    {summary.netMinor > 0 ? "+" : ""}{moneyLabel(summary.netMinor, summary.currency)}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </section>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Account</TableHead>
            <TableHead className="w-48">Category</TableHead>
            <TableHead>Owner</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Edit</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isCredit = row.type === "credit"
            const personal = currentPersonal(row)
            return (
              <TableRow key={row.id}>
                <TableCell className="text-muted-foreground tabular">
                  {dateLabel(row.txnDate)}
                </TableCell>
                <TableCell className="max-w-[20rem] truncate font-medium text-foreground">
                  {row.description}
                  {row.debtId && (
                    <div className="truncate text-xs font-normal text-muted-foreground" title={row.debtName ?? undefined}>
                      Debt payment · {row.debtName ?? "Linked debt"}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.account ?? "—"}
                </TableCell>
                <TableCell>
                  {row.debtId || row.categoryLocked ? (
                    <Badge variant="outline" className="gap-1">
                      {row.debtId ? "Debt" : row.categoryName ?? "Locked"}
                    </Badge>
                  ) : (
                    <Select
                      items={categoryItems}
                      value={currentCatValue(row)}
                      onValueChange={(v) => onRecategorize(row, String(v))}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue />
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
                <TableCell>
                  {/* Per-row personal/family flag — click to flip. */}
                  <button
                    type="button"
                    onClick={() => onTogglePersonal(row)}
                    disabled={isPending}
                    aria-pressed={personal}
                    aria-label={`Count as ${personal ? "family" : "personal"}`}
                    title={personal ? "Counts in your budget — click for family" : "Excluded from your budget — click for personal"}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      personal
                        ? "border-transparent bg-primary/12 text-primary hover:bg-primary/20"
                        : "border-border bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {personal ? <User className="size-3" /> : <Users className="size-3" />}
                    {personal ? "Personal" : "Family"}
                  </button>
                </TableCell>
                <TableCell
                  className={
                    "text-right tabular font-medium " +
                    (isCredit ? "text-positive" : "text-foreground")
                  }
                >
                  {isCredit ? "+" : "−"}
                  {moneyLabel(Math.abs(row.amountMinor), row.currency)}
                </TableCell>
                <TableCell>
                  <TransactionDialog
                    transaction={row}
                    categories={categories}
                    debts={debts}
                    currency={currency}
                    trigger={
                      <button
                        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                        aria-label={`Edit ${row.description}`}
                      >
                        <Pencil />
                      </button>
                    }
                  />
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
