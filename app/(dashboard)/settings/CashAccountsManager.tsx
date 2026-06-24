"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteCashAccount, upsertCashAccount } from "@/app/actions/cash"
import type { CashAccount } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

function toMinorClient(value: string): number {
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

function fmtClient(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100)
  } catch {
    return (minor / 100).toFixed(2)
  }
}

export function CashAccountsManager({
  initial,
  currency,
}: {
  initial: CashAccount[]
  currency: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const [name, setName] = React.useState("")
  const [balance, setBalance] = React.useState("")

  const total = initial.reduce((s, a) => s + a.balanceMinor, 0)

  function add(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error("Name the account")
      return
    }
    startTransition(async () => {
      try {
        await upsertCashAccount({
          name: name.trim(),
          balanceMinor: toMinorClient(balance),
          currency,
        })
        setName("")
        setBalance("")
        toast.success("Account saved")
        router.refresh()
      } catch {
        toast.error("Couldn't save the account.")
      }
    })
  }

  function updateBalance(acc: CashAccount, value: string) {
    const next = toMinorClient(value)
    if (next === acc.balanceMinor) return
    startTransition(async () => {
      try {
        await upsertCashAccount({
          id: acc.id,
          name: acc.name,
          balanceMinor: next,
          currency: acc.currency,
        })
        router.refresh()
      } catch {
        toast.error("Couldn't update the balance.")
      }
    })
  }

  function remove(id: string) {
    startTransition(async () => {
      try {
        await deleteCashAccount(id)
        toast.success("Account removed")
        router.refresh()
      } catch {
        toast.error("Couldn't remove the account.")
      }
    })
  }

  return (
    <div className="space-y-4">
      {initial.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {initial.map((acc) => (
            <li key={acc.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">{acc.name}</span>
              <Input
                type="number"
                step="0.01"
                inputMode="decimal"
                defaultValue={String(acc.balanceMinor / 100)}
                onBlur={(e) => updateBalance(acc, e.target.value)}
                className="w-32 text-right tabular"
                aria-label={`Balance for ${acc.name}`}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(acc.id)}
                disabled={isPending}
                aria-label={`Remove ${acc.name}`}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
          <li className="flex items-center justify-between px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">Combined total</span>
            <span className="font-medium tabular text-foreground">{fmtClient(total, currency)}</span>
          </li>
        </ul>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="cash-name">Account</Label>
          <Input
            id="cash-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Revolut"
            className="w-48"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="cash-balance">Balance ({currency})</Label>
          <Input
            id="cash-balance"
            type="number"
            step="0.01"
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            placeholder="0.00"
            className="w-36"
          />
        </div>
        <Button type="submit" disabled={isPending}>
          <Plus />
          Add account
        </Button>
      </form>
    </div>
  )
}
