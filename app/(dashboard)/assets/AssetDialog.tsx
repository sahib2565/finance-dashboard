"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { deleteAsset, upsertAsset } from "@/app/actions/assets"
import type { AssetInput, AssetView } from "@/lib/types"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

type AssetDialogProps = {
  asset?: AssetView
  currency: string
  trigger?: React.ReactElement
}

export function AssetDialog({ asset, currency, trigger }: AssetDialogProps) {
  const [open, setOpen] = React.useState(false)
  const busyRef = React.useRef(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busyRef.current) setOpen(next)
      }}
    >
      <DialogTrigger
        render={
          trigger ?? (
            <button
              type="button"
              className={buttonVariants({ size: "sm", className: "min-h-10" })}
            >
              <Plus aria-hidden="true" />
              Add asset
            </button>
          )
        }
      />
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        {open && (
          <AssetForm
            asset={asset}
            currency={currency}
            busyRef={busyRef}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AssetForm({
  asset,
  currency,
  busyRef,
  onDone,
}: AssetDialogProps & {
  busyRef: React.RefObject<boolean>
  onDone: () => void
}) {
  const router = useRouter()
  const prefix = React.useId()
  const [isPending, startTransition] = React.useTransition()
  const [operation, setOperation] = React.useState<"save" | "delete">("save")
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [name, setName] = React.useState(asset?.name ?? "")
  const [value, setValue] = React.useState(
    asset ? (asset.valueMinor / 100).toFixed(2) : "",
  )
  const [ownCurrency, setOwnCurrency] = React.useState(
    asset?.currency ?? currency,
  )
  const [annualRate, setAnnualRate] = React.useState(
    String(asset?.annualChangePct ?? 0),
  )
  const today = new Date().toISOString().slice(0, 10)
  const [valuationDate, setValuationDate] = React.useState(
    asset?.valuationDate ?? today,
  )
  const [notes, setNotes] = React.useState(asset?.notes ?? "")

  function mutate(kind: "save" | "delete", action: () => Promise<unknown>) {
    if (busyRef.current) return
    busyRef.current = true
    setOperation(kind)
    setError(null)
    startTransition(async () => {
      try {
        await action()
        toast.success(
          kind === "delete"
            ? "Asset deleted"
            : asset
              ? "Asset updated"
              : "Asset added",
        )
        onDone()
        router.refresh()
      } catch {
        setError(
          kind === "delete"
            ? "Couldn't delete the asset. Please try again."
            : "Couldn't save the asset. Please check your entries and try again.",
        )
      } finally {
        busyRef.current = false
      }
    })
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current || confirmDelete) return
    // Parse hundredths exactly instead of rounding an imprecise floating-point product.
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value)
    const valueMinor = match
      ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
      : NaN
    const annualChangePct = Number(annualRate)
    const parsedDate = new Date(`${valuationDate}T00:00:00.000Z`)
    let message: string | null = null
    if (!name.trim() || name.length > 120)
      message = "Enter a name of 1–120 characters."
    else if (
      !Number.isSafeInteger(valueMinor) ||
      valueMinor < 0 ||
      valueMinor > 100000000000000
    )
      message =
        "Enter a value from 0 to 1,000,000,000,000 with at most two decimal places."
    else if (!/^[A-Z]{3}$/.test(ownCurrency))
      message = "Enter a three-letter uppercase currency code, such as EUR."
    else if (
      !annualRate.trim() ||
      !Number.isFinite(annualChangePct) ||
      annualChangePct < -100 ||
      annualChangePct > 1000
    )
      message = "Enter an annual rate from −100% to 1,000%."
    else if (
      !/^\d{4}-\d{2}-\d{2}$/.test(valuationDate) ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== valuationDate ||
      valuationDate > today
    )
      message = "Choose a valid valuation date on or before today."
    else if (notes.length > 2000)
      message = "Keep notes to 2,000 characters or fewer."
    if (message) {
      setError(message)
      return
    }

    const input: AssetInput = {
      id: asset?.id,
      name: name.trim(),
      valueMinor,
      currency: ownCurrency,
      annualChangePct,
      valuationDate,
      notes: notes.trim() || null,
    }
    mutate("save", () => upsertAsset(input))
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{asset ? "Edit asset" : "Add asset"}</DialogTitle>
        <DialogDescription>
          Record its value on a known date. A negative annual rate estimates
          depreciation. Keep bank accounts and Portfolio holdings in their
          existing sections.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="grid gap-4" aria-busy={isPending}>
        <fieldset
          disabled={isPending || confirmDelete}
          className="grid min-w-0 gap-4 disabled:opacity-60"
        >
          <div className="grid gap-2">
            <Label htmlFor={`${prefix}-name`}>Name</Label>
            <Input
              id={`${prefix}-name`}
              name="name"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Car, home, or artwork"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="grid gap-2">
              <Label htmlFor={`${prefix}-value`}>
                Stored value ({ownCurrency === "EUR" ? "€" : ownCurrency || "currency"})
              </Label>
              <Input
                id={`${prefix}-value`}
                name="value"
                type="number"
                inputMode="decimal"
                required
                min="0"
                max="1000000000000"
                step="0.01"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${prefix}-currency`}>Currency</Label>
              <Input
                id={`${prefix}-currency`}
                name="currency"
                required
                minLength={3}
                maxLength={3}
                pattern="[A-Z]{3}"
                title="Three-letter uppercase ISO currency code, e.g. EUR"
                autoCapitalize="characters"
                value={ownCurrency}
                onChange={(event) =>
                  setOwnCurrency(event.target.value.toUpperCase())
                }
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={`${prefix}-rate`}>Annual change (%)</Label>
              <Input
                id={`${prefix}-rate`}
                name="annualChangePct"
                type="number"
                required
                min="-100"
                max="1000"
                step="0.001"
                value={annualRate}
                aria-describedby={`${prefix}-rate-help`}
                onChange={(event) => setAnnualRate(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${prefix}-date`}>Valuation date</Label>
              <Input
                id={`${prefix}-date`}
                name="valuationDate"
                type="date"
                required
                max={today}
                value={valuationDate}
                onChange={(event) => setValuationDate(event.target.value)}
              />
            </div>
          </div>
          <p
            id={`${prefix}-rate-help`}
            className="text-xs text-muted-foreground"
          >
            For example, −10% estimates depreciation; 3% estimates growth. Use
            0% for an unchanged value.
          </p>
          <div className="grid gap-2">
            <Label htmlFor={`${prefix}-notes`}>Notes (optional)</Label>
            <textarea
              id={`${prefix}-notes`}
              name="notes"
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="w-full min-w-0 resize-y rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              placeholder="Condition, source of valuation, or other details"
            />
          </div>
        </fieldset>

        {confirmDelete && (
          <div
            className="space-y-3 rounded-lg border border-destructive/40 p-3"
            role="group"
            aria-labelledby={`${prefix}-delete`}
          >
            <p
              id={`${prefix}-delete`}
              className="text-sm [overflow-wrap:anywhere]"
            >
              Delete “{asset?.name}”? This removes it from your assets and net
              worth. This cannot be undone.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                className="min-h-10"
                onClick={() => setConfirmDelete(false)}
              >
                Keep asset
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isPending}
                className="min-h-10"
                onClick={() => {
                  if (asset && confirmDelete)
                    mutate("delete", () => deleteAsset(asset.id))
                }}
              >
                {isPending && operation === "delete"
                  ? "Deleting…"
                  : "Confirm delete"}
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          {asset && !confirmDelete && (
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              className="min-h-10 sm:mr-auto"
              onClick={() => {
                setError(null)
                setConfirmDelete(true)
              }}
            >
              <Trash2 aria-hidden="true" /> Delete
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            className="min-h-10"
            onClick={onDone}
          >
            Cancel
          </Button>
          {!confirmDelete && (
            <Button type="submit" disabled={isPending} className="min-h-10">
              {isPending ? "Saving…" : asset ? "Save changes" : "Add asset"}
            </Button>
          )}
        </DialogFooter>
      </form>
    </>
  )
}
