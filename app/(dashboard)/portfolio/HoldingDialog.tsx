"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteHolding, upsertHolding } from "@/app/actions/portfolio"
import type { HoldingView } from "@/lib/types"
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

/** Major-units string → integer minor units. Client-side; no server money import. */
function toMinorClient(value: string): number {
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(Math.abs(n) * 100)
}

export type HoldingDialogProps = {
  /** Existing position to edit; omit for a create dialog. */
  holding?: HoldingView
  /** Base currency to stamp on new positions. */
  currency: string
  /** Render-prop trigger; defaults to an "Add position" button. */
  trigger?: React.ReactNode
}

export function HoldingDialog({ holding, currency, trigger }: HoldingDialogProps) {
  const [open, setOpen] = React.useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger != null ? (
            (trigger as React.ReactElement)
          ) : (
            <button className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Plus />
              Add position
            </button>
          )
        }
      />
      <DialogContent>
        {open && (
          <HoldingForm
            key={holding?.id ?? "new"}
            holding={holding}
            currency={currency}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function HoldingForm({
  holding,
  currency,
  onDone,
}: {
  holding?: HoldingView
  currency: string
  onDone: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const isEdit = Boolean(holding)

  const [costCurrency, setCostCurrency] = React.useState(holding?.currency ?? currency)
  const [ticker, setTicker] = React.useState(holding?.ticker ?? "")
  const [exchange, setExchange] = React.useState(holding?.exchange ?? "")
  const [quantity, setQuantity] = React.useState(holding ? String(holding.quantity) : "")
  // Medium price = total cost basis / quantity, back in major units.
  const [mediumPrice, setMediumPrice] = React.useState(
    holding && holding.quantity > 0
      ? (holding.costBasisMinor / holding.quantity / 100).toFixed(2)
      : ""
  )
  const [account, setAccount] = React.useState(holding?.account ?? "")

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!ticker.trim()) {
      toast.error("Enter a ticker")
      return
    }
    const qty = Number.parseFloat(quantity)
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Enter a quantity greater than zero")
      return
    }
    const unitCostMinor = toMinorClient(mediumPrice)
    if (unitCostMinor <= 0) {
      toast.error("Enter the medium price (average price per share)")
      return
    }
    startTransition(async () => {
      try {
        await upsertHolding({
          id: holding?.id,
          ticker: ticker.trim(),
          exchange: exchange.trim(),
          quantity: qty,
          unitCostMinor,
          account: account.trim() || null,
          currency: costCurrency,
        })
        toast.success(isEdit ? "Position updated" : "Position added")
        onDone()
        router.refresh()
      } catch (err) {
        toast.error(
          err instanceof Error && err.message.includes("already")
            ? err.message
            : "Couldn't save the position. Please try again."
        )
      }
    })
  }

  function onDelete() {
    if (!holding) return
    startTransition(async () => {
      try {
        await deleteHolding(holding.id)
        toast.success("Position deleted")
        onDone()
        router.refresh()
      } catch {
        toast.error("Couldn't delete the position. Please try again.")
      }
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? "Edit position" : "Add position"}</DialogTitle>
        <DialogDescription>
          Cost basis = quantity × medium price. The exchange picks the price listing
          (e.g. XETR, MILANO BORSA — blank for US).
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="pos-ticker">Ticker</Label>
            <Input
              id="pos-ticker"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="e.g. QDVE"
              autoFocus={!isEdit}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pos-exchange">Exchange</Label>
            <Input
              id="pos-exchange"
              value={exchange}
              onChange={(e) => setExchange(e.target.value.toUpperCase())}
              placeholder="XETR · MILANO BORSA · US"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="pos-qty">Quantity</Label>
            <Input
              id="pos-qty"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pos-price">Medium price ({costCurrency})</Label>
            <Input
              id="pos-price"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={mediumPrice}
              onChange={(e) => setMediumPrice(e.target.value)}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="pos-currency">Purchase-cost currency</Label>
          <Input id="pos-currency" value={costCurrency} required pattern="[A-Z]{3}" maxLength={3}
            onChange={e => setCostCurrency(e.target.value.toUpperCase())} />
          <p className="text-xs text-muted-foreground">Currency of your average buy price, such as EUR or USD. This can differ from the trading currency.</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pos-account">Account</Label>
          <Input
            id="pos-account"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            placeholder="optional, e.g. Trade Republic"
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
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Add position"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}
