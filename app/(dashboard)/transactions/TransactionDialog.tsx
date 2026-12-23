"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteTransaction, upsertTransaction } from "@/app/actions/transactions"
import type { CategoryView, DebtView, TransactionView, TxnType } from "@/lib/types"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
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

const UNCATEGORIZED = "__none__"
const NO_DEBT = "__no_debt__"

/** Major-units string → integer minor units. Client-side; no server money import. */
function toMinorClient(value: string): number {
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(Math.abs(n) * 100)
}

export type TransactionDialogProps = {
  /** Existing transaction to edit; omit for a create dialog. */
  transaction?: TransactionView
  categories: CategoryView[]
  debts: DebtView[]
  /** Base currency to stamp on new transactions. */
  currency: string
  /** Render-prop trigger; defaults to an "Add transaction" button. */
  trigger?: React.ReactNode
}

export function TransactionDialog({
  transaction,
  categories,
  debts,
  currency,
  trigger,
}: TransactionDialogProps) {
  const [open, setOpen] = React.useState(false)
  const mutationLockRef = React.useRef(false)

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!mutationLockRef.current) setOpen(next)
    }}>
      <DialogTrigger
        render={
          trigger != null ? (
            (trigger as React.ReactElement)
          ) : (
            <button className={buttonVariants({ size: "sm" })}>
              <Plus />
              Add transaction
            </button>
          )
        }
      />
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        {/* Keyed by `open` so the form remounts and re-seeds each time it opens. */}
        {open && (
          <TransactionForm
            key={transaction?.id ?? "new"}
            transaction={transaction}
            categories={categories}
            debts={debts}
            currency={currency}
            mutationLockRef={mutationLockRef}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TransactionForm({
  transaction,
  categories,
  debts,
  currency,
  mutationLockRef,
  onDone,
}: {
  transaction?: TransactionView
  categories: CategoryView[]
  debts: DebtView[]
  currency: string
  mutationLockRef: React.RefObject<boolean>
  onDone: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const isEdit = Boolean(transaction)
  const [error, setError] = React.useState<string | null>(null)

  const [txnDate, setTxnDate] = React.useState(
    transaction?.txnDate ?? new Date().toISOString().slice(0, 10)
  )
  const [description, setDescription] = React.useState(transaction?.description ?? "")
  const [amount, setAmount] = React.useState(
    transaction ? String(transaction.amountMinor / 100) : ""
  )
  const [type, setType] = React.useState<TxnType>(transaction?.type ?? "debit")
  const [debtId, setDebtId] = React.useState<string | null>(transaction?.debtId ?? null)
  const [categoryId, setCategoryId] = React.useState<string>(
    transaction?.categoryId ?? UNCATEGORIZED
  )
  const [account, setAccount] = React.useState(transaction?.account ?? "")
  const [isPersonal, setIsPersonal] = React.useState(transaction?.isPersonal ?? true)
  const selectedDebt = debts.find((debt) => debt.id === debtId)
  const amountCurrency = transaction?.currency ?? selectedDebt?.currency ?? currency
  const today = new Date().toISOString().slice(0, 10)
  const availableDebts = debts.filter(
    (debt) => debt.remainingMinor > 0 || debt.id === transaction?.debtId
  )
  const debtItems: Record<string, string> = { [NO_DEBT]: "No linked debt" }
  for (const debt of availableDebts) {
    debtItems[debt.id] = `${debt.name} (${debt.currency})${debt.remainingMinor <= 0 ? " · Paid off" : ""}`
  }
  if (transaction?.debtId && !debtItems[transaction.debtId]) {
    debtItems[transaction.debtId] = transaction.debtName ?? "Linked debt unavailable"
  }
  const debtCategoryId = categories.find((category) => category.name === "Debt")?.id ?? null

  // Base UI SelectValue renders labels from this map.
  const typeItems = { debit: "Expense", credit: "Income" }
  const categoryItems = React.useMemo(() => {
    const items: Record<string, string> = { [UNCATEGORIZED]: "Uncategorized" }
    for (const c of categories) items[c.id] = c.name
    return items
  }, [categories])

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (mutationLockRef.current || isPending) return
    setError(null)
    if (!description.trim()) {
      toast.error("Add a description")
      return
    }
    const amountMinor = toMinorClient(amount)
    if (amountMinor <= 0) {
      toast.error("Enter an amount greater than zero")
      return
    }
    if (debtId) {
      if (!selectedDebt) {
        setError("This debt is unavailable. Reload the page or clear the debt link.")
        return
      }
      if (type !== "debit") {
        setError("Debt payments must be expenses.")
        return
      }
      if (amountCurrency !== selectedDebt.currency) {
        setError(`This transaction is in ${amountCurrency}. Choose a debt in the same currency.`)
        return
      }
      if (!txnDate || txnDate < selectedDebt.paymentTrackingStartDate || txnDate > today) {
        setError(`Payment date must be between ${selectedDebt.paymentTrackingStartDate} and ${today}.`)
        return
      }
    }
    mutationLockRef.current = true
    startTransition(async () => {
      try {
        const result = await upsertTransaction({
          id: transaction?.id,
          txnDate,
          description: description.trim(),
          amountMinor,
          type,
          categoryId: debtId ? debtCategoryId : categoryId === UNCATEGORIZED ? null : categoryId,
          debtId,
          account: account.trim() || null,
          isPersonal,
          currency: amountCurrency,
        })
        if ("error" in result) {
          setError(result.error)
          return
        }
        toast.success(isEdit ? "Transaction updated" : "Transaction added")
        onDone()
        router.refresh()
      } catch {
        setError("Couldn't save the transaction. Please try again.")
      } finally {
        mutationLockRef.current = false
      }
    })
  }

  function onDelete() {
    if (!transaction || mutationLockRef.current || isPending) return
    setError(null)
    mutationLockRef.current = true
    startTransition(async () => {
      try {
        await deleteTransaction(transaction.id)
        toast.success("Transaction deleted")
        onDone()
        router.refresh()
      } catch {
        setError("Couldn't delete the transaction. Please try again.")
      } finally {
        mutationLockRef.current = false
      }
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? "Edit transaction" : "Add transaction"}</DialogTitle>
        <DialogDescription>
          Amounts are entered in {amountCurrency}. Link an expense to a debt to record a
          payment, including a partial payment.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="grid gap-4">
        <fieldset disabled={isPending} className="grid min-w-0 gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="txn-date">Date</Label>
              <Input
                id="txn-date"
                type="date"
                min={selectedDebt?.paymentTrackingStartDate}
                max={debtId ? today : undefined}
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select
                items={typeItems}
                value={type}
                disabled={isPending}
                onValueChange={(v) => {
                  if (v !== "credit" && v !== "debit") return
                  setType(v)
                  if (v === "credit") setDebtId(null)
                  setError(null)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="debit">Expense</SelectItem>
                  <SelectItem value="credit">Income</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="txn-desc">Description</Label>
            <Input
              id="txn-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. ESSELUNGA MILANO"
              autoFocus={!isEdit}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="txn-amount">Amount ({amountCurrency})</Label>
              <Input
                id="txn-amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="txn-account">Account</Label>
              <Input
                id="txn-account"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="optional"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="txn-debt">Debt payment (optional)</Label>
            <Select
              items={debtItems}
              value={debtId ?? NO_DEBT}
              disabled={isPending}
              onValueChange={(value) => {
                if (value == null) return
                const next = value === NO_DEBT ? null : String(value)
                setDebtId(next)
                if (next) setType("debit")
                setError(null)
              }}
            >
              <SelectTrigger id="txn-debt" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(debtItems).map(([id, label]) => (
                  <SelectItem key={id} value={id}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedDebt && (
              <p className="text-xs text-muted-foreground">
                Payments can be recorded from {selectedDebt.paymentTrackingStartDate} through today.
                {isEdit && amountCurrency !== selectedDebt.currency && (
                  <> Choose a debt in {amountCurrency} to match this transaction.</>
                )}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="txn-category">Category</Label>
            {debtId ? (
              <Input id="txn-category" value="Debt" disabled />
            ) : (
              <Select
                items={categoryItems}
                value={categoryId}
                disabled={isPending}
                onValueChange={(v) => setCategoryId(String(v))}
              >
                <SelectTrigger id="txn-category" className="w-full">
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
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 px-4 py-3">
            <div className="space-y-0.5">
              <Label htmlFor="txn-personal" className="text-sm">
                Personal transaction
              </Label>
              <p className="text-xs text-muted-foreground">
                Turn off for a family transaction — it won&apos;t be included in Overview or Spending.
              </p>
            </div>
            <Switch
              id="txn-personal"
              disabled={isPending}
              checked={isPersonal}
              onCheckedChange={(v) => setIsPersonal(Boolean(v))}
            />
          </div>
        </fieldset>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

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
          <DialogClose disabled={isPending} render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Add transaction"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
