"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteDebt, upsertDebt } from "@/app/actions/debts"
import type { DebtView } from "@/lib/types"
import { Button, buttonVariants } from "@/components/ui/button"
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

/** Major-units → integer minor units. Client-side; no server money import. */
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

export type DebtDialogProps = {
  debt?: DebtView
  currency: string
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
            <button className={buttonVariants({ size: "sm" })}>
              <Plus />
              Add debt
            </button>
          )
        }
      />
      <DialogContent>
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
  const amountCurrency = debt?.currency ?? currency

  const [name, setName] = React.useState(debt?.name ?? "")
  const [monthlyPayment, setMonthlyPayment] = React.useState(
    debt ? String(debt.monthlyPaymentMinor / 100) : ""
  )
  const [taeg, setTaeg] = React.useState(debt ? String(debt.taeg) : "")
  const [monthsLeft, setMonthsLeft] = React.useState(
    debt ? String(debt.monthsTotal) : ""
  )

  const paymentMinor = toMinorClient(monthlyPayment)
  const months = Number.parseInt(monthsLeft, 10) || 0
  const totalPreview = paymentMinor * months

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error("Give the debt a description")
      return
    }
    if (paymentMinor <= 0) {
      toast.error("Enter a monthly payment")
      return
    }
    if (months <= 0) {
      toast.error(isEdit ? "Enter the total number of installments" : "Enter how many months are left")
      return
    }
    startTransition(async () => {
      try {
        await upsertDebt({
          id: debt?.id,
          name: name.trim(),
          monthlyPaymentMinor: paymentMinor,
          taeg: Number.parseFloat(taeg) || 0,
          monthsTotal: months,
          startDate: debt?.startDate ?? new Date().toISOString().slice(0, 10),
          currency: amountCurrency,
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
          {isEdit
            ? "Update the loan terms while keeping its start date and recorded payment history."
            : "Enter the monthly payment, TAEG, and months left. Progress starts at zero today and advances when you link expense transactions."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="debt-name">Description</Label>
          <Input
            id="debt-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Car loan — Fiat 500"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="debt-payment">Monthly payment ({amountCurrency})</Label>
            <Input
              id="debt-payment"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={monthlyPayment}
              onChange={(e) => setMonthlyPayment(e.target.value)}
              placeholder="0.00"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="debt-taeg">TAEG %</Label>
            <Input
              id="debt-taeg"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={taeg}
              onChange={(e) => setTaeg(e.target.value)}
              placeholder="8.25"
            />
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="debt-months">{isEdit ? "Total installments" : "Months left"}</Label>
          <Input
            id="debt-months"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={monthsLeft}
            onChange={(e) => setMonthsLeft(e.target.value)}
            placeholder="24"
            aria-describedby={isEdit ? "debt-months-help" : undefined}
          />
          {isEdit && (
            <p id="debt-months-help" className="text-xs text-muted-foreground">
              Includes installments already paid. Changing this updates the total amount owed.
            </p>
          )}
        </div>

        {totalPreview > 0 && (
          <p className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-sm text-muted-foreground">
            {isEdit ? "Total loan amount: " : "Total to pay: "}
            <span className="font-medium tabular text-foreground">
              {fmtClient(totalPreview, amountCurrency)}
            </span>{" "}
            across {months} {months === 1 ? "installment" : "installments"}.
          </p>
        )}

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
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Add debt"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
