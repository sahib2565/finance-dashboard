"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteDebt, upsertDebt } from "@/app/actions/debts"
import type { DebtType, DebtView } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const DEBT_TYPES: { value: DebtType; label: string }[] = [
  { value: "credit_card", label: "Credit card" },
  { value: "loan", label: "Loan" },
  { value: "mortgage", label: "Mortgage" },
  { value: "other", label: "Other" },
]

/** Major-units (e.g. "1,800.50") → integer minor units. Client-side; no server money import. */
function toMinorClient(value: string): number {
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

export type DebtDialogProps = {
  /** Existing debt to edit; omit for a create dialog. */
  debt?: DebtView
  /** Base currency to stamp on new debts. */
  currency: string
  /** Render-prop trigger; defaults to an "Add debt" button. */
  trigger?: React.ReactNode
}

export function DebtDialog({ debt, currency, trigger }: DebtDialogProps) {
  const [open, setOpen] = React.useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger != null ? (
            (trigger as React.ReactElement)
          ) : (
            <Button size="sm">
              <Plus />
              Add debt
            </Button>
          )
        }
      />
      <DialogContent>
        {/* Keyed by `open` so the form remounts and re-seeds initial state each
            time it opens — no reset-in-effect needed. */}
        {open && (
          <DebtForm
            key={debt?.id ?? "new"}
            debt={debt}
            currency={currency}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function DebtForm({
  debt,
  currency,
  onDone,
}: {
  debt?: DebtView
  currency: string
  onDone: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const isEdit = Boolean(debt)

  const [name, setName] = React.useState(debt?.name ?? "")
  const [type, setType] = React.useState<DebtType>(debt?.type ?? "credit_card")
  const [balance, setBalance] = React.useState(
    debt ? String(debt.balanceMinor / 100) : ""
  )
  const [apr, setApr] = React.useState(debt ? String(debt.apr) : "")
  const [minPayment, setMinPayment] = React.useState(
    debt ? String(debt.minPaymentMinor / 100) : ""
  )
  const [dueDay, setDueDay] = React.useState(
    debt?.dueDay != null ? String(debt.dueDay) : ""
  )

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error("Give the debt a name")
      return
    }
    startTransition(async () => {
      try {
        await upsertDebt({
          id: debt?.id,
          name: name.trim(),
          type,
          balanceMinor: toMinorClient(balance),
          currency,
          apr: Number.parseFloat(apr) || 0,
          minPaymentMinor: toMinorClient(minPayment),
          dueDay: dueDay ? Number.parseInt(dueDay, 10) : null,
        })
        toast.success(isEdit ? "Debt updated" : "Debt added")
        onDone()
        router.refresh()
      } catch {
        toast.error("Couldn't save the debt. Please try again.")
      }
    })
  }

  function onDelete() {
    if (!debt) return
    startTransition(async () => {
      try {
        await deleteDebt(debt.id)
        toast.success("Debt deleted")
        onDone()
        router.refresh()
      } catch {
        toast.error("Couldn't delete the debt. Please try again.")
      }
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? "Edit debt" : "Add debt"}</DialogTitle>
        <DialogDescription>
          Amounts are entered in {currency} major units.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="debt-name">Name</Label>
          <Input
            id="debt-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Visa card"
            autoFocus
          />
        </div>

        <div className="grid gap-2">
          <Label>Type</Label>
          <Select value={type} onValueChange={(v) => setType(v as DebtType)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEBT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="debt-balance">Balance</Label>
            <Input
              id="debt-balance"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="debt-apr">APR %</Label>
            <Input
              id="debt-apr"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={apr}
              onChange={(e) => setApr(e.target.value)}
              placeholder="19.99"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="debt-min">Min. payment</Label>
            <Input
              id="debt-min"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={minPayment}
              onChange={(e) => setMinPayment(e.target.value)}
              placeholder="0.00"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="debt-due">Due day (1–31)</Label>
            <Input
              id="debt-due"
              type="number"
              min="1"
              max="31"
              inputMode="numeric"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              placeholder="optional"
            />
          </div>
        </div>

        <DialogFooter className="items-center">
          {isEdit && (
            <Button
              type="button"
              variant="destructive"
              onClick={onDelete}
              disabled={isPending}
              className="sm:mr-auto"
            >
              <Trash2 />
              Delete
            </Button>
          )}
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Add debt"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
