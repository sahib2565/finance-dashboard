"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteTransaction, upsertTransaction } from "@/app/actions/transactions"
import type { CategoryView, TransactionView, TxnType } from "@/lib/types"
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
  /** Base currency to stamp on new transactions. */
  currency: string
  /** Render-prop trigger; defaults to an "Add transaction" button. */
  trigger?: React.ReactNode
}

export function TransactionDialog({
  transaction,
  categories,
  currency,
  trigger,
}: TransactionDialogProps) {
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
              Add transaction
            </button>
          )
        }
      />
      <DialogContent>
        {/* Keyed by `open` so the form remounts and re-seeds each time it opens. */}
        {open && (
          <TransactionForm
            key={transaction?.id ?? "new"}
            transaction={transaction}
            categories={categories}
            currency={currency}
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
  currency,
  onDone,
}: {
  transaction?: TransactionView
  categories: CategoryView[]
  currency: string
  onDone: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const isEdit = Boolean(transaction)

  const [txnDate, setTxnDate] = React.useState(
    transaction?.txnDate ?? new Date().toISOString().slice(0, 10)
  )
  const [description, setDescription] = React.useState(transaction?.description ?? "")
  const [amount, setAmount] = React.useState(
    transaction ? String(transaction.amountMinor / 100) : ""
  )
  const [type, setType] = React.useState<TxnType>(transaction?.type ?? "debit")
  const [categoryId, setCategoryId] = React.useState<string>(
    transaction?.categoryId ?? UNCATEGORIZED
  )
  const [account, setAccount] = React.useState(transaction?.account ?? "")
  const [isPersonal, setIsPersonal] = React.useState(transaction?.isPersonal ?? true)

  // Base UI SelectValue renders labels from this map.
  const typeItems = { debit: "Expense", credit: "Income" }
  const categoryItems = React.useMemo(() => {
    const items: Record<string, string> = { [UNCATEGORIZED]: "Uncategorized" }
    for (const c of categories) items[c.id] = c.name
    return items
  }, [categories])

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!description.trim()) {
      toast.error("Add a description")
      return
    }
    const amountMinor = toMinorClient(amount)
    if (amountMinor <= 0) {
      toast.error("Enter an amount greater than zero")
      return
    }
    startTransition(async () => {
      try {
        await upsertTransaction({
          id: transaction?.id,
          txnDate,
          description: description.trim(),
          amountMinor,
          type,
          categoryId: categoryId === UNCATEGORIZED ? null : categoryId,
          account: account.trim() || null,
          isPersonal,
          currency,
        })
        toast.success(isEdit ? "Transaction updated" : "Transaction added")
        onDone()
        router.refresh()
      } catch {
        toast.error("Couldn't save the transaction. Please try again.")
      }
    })
  }

  function onDelete() {
    if (!transaction) return
    startTransition(async () => {
      try {
        await deleteTransaction(transaction.id)
        toast.success("Transaction deleted")
        onDone()
        router.refresh()
      } catch {
        toast.error("Couldn't delete the transaction. Please try again.")
      }
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? "Edit transaction" : "Add transaction"}</DialogTitle>
        <DialogDescription>
          Amounts are entered in {currency}. Leave the category empty to let your rules
          categorize it.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="txn-date">Date</Label>
            <Input
              id="txn-date"
              type="date"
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
              onValueChange={(v) => setType(v as TxnType)}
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
            <Label htmlFor="txn-amount">Amount ({currency})</Label>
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
          <Label>Category</Label>
          <Select
            items={categoryItems}
            value={categoryId}
            onValueChange={(v) => setCategoryId(String(v))}
          >
            <SelectTrigger className="w-full">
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
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 px-4 py-3">
          <div className="space-y-0.5">
            <Label htmlFor="txn-personal" className="text-sm">
              Personal transaction
            </Label>
            <p className="text-xs text-muted-foreground">
              Turn off for a family transaction — it won&apos;t count toward your budget.
            </p>
          </div>
          <Switch
            id="txn-personal"
            checked={isPersonal}
            onCheckedChange={(v) => setIsPersonal(Boolean(v))}
          />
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
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Add transaction"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
