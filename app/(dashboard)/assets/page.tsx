import { requireSession } from '@/lib/server/session';
import { Boxes, Pencil } from "lucide-react"

import { getAssetsSummary, listAssets } from "@/app/actions/assets"
import { getSettings } from "@/app/actions/settings"
import type { AssetsSummary, AssetView } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { EmptyState } from "@/components/states"
import { buttonVariants } from "@/components/ui/button"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { AssetDialog } from "./AssetDialog"

export const dynamic = "force-dynamic"

// Every currency uses integer hundredths in the assets contract.
function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: currency === "EUR" ? "symbol" : "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minor / 100)
}

export default async function AssetsPage() {
  await requireSession();
  const [rowsResult, summaryResult, settingsResult] = await Promise.allSettled([
    listAssets(),
    getAssetsSummary(),
    getSettings(),
  ])
  const assets: AssetView[] =
    rowsResult.status === "fulfilled" ? rowsResult.value : []
  const summary: AssetsSummary | null =
    summaryResult.status === "fulfilled" ? summaryResult.value : null
  const currency =
    summary?.currency ||
    (settingsResult.status === "fulfilled"
      ? settingsResult.value.baseCurrency
      : "EUR") ||
    "EUR"
  const estimates = new Map(summary?.assets.map((asset) => [asset.id, asset]))
  const currencyLabel = currency === "EUR" ? "€" : currency
  const amountClass =
    "min-w-0 break-words [overflow-wrap:anywhere] font-heading text-xl font-bold tracking-tight tabular sm:text-2xl"
  const statClass =
    "min-w-0 [&>p.font-heading]:text-2xl [&>p.font-heading]:[overflow-wrap:anywhere] xl:[&>p.font-heading]:text-3xl"

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Personal wealth"
        title="Assets"
        description="Track property, vehicles, and other valuables with estimated growth or depreciation."
        actions={<AssetDialog currency={currency} />}
      />

      <p className="rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
        These assets contribute to your net worth. To avoid double-counting, do
        not add bank accounts or holdings already tracked in Portfolio.
      </p>

      {!summary && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 p-5 text-sm"
        >
          Asset estimates and totals are unavailable. Valuations or daily
          exchange rates could not be loaded. Your stored assets can still be
          edited. Please try again shortly.
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          label="Estimated total today"
          value={
            summary ? money(summary.totalValueMinor, currency) : "Unavailable"
          }
          footnote={
            summary
              ? `As of ${summary.asOf.slice(0, 10)} · ${currencyLabel}`
              : "Waiting for valuations"
          }
          className={statClass}
        />
        <StatCard
          label="One-year estimate"
          value={
            summary
              ? money(summary.nextYearValueMinor, currency)
              : "Unavailable"
          }
          footnote="Estimated value one year from today"
          className={statClass}
        />
        <StatCard
          label="Expected annual change"
          value={
            summary
              ? `${summary.annualChangeMinor > 0 ? "+" : ""}${money(summary.annualChangeMinor, currency)}`
              : "Unavailable"
          }
          footnote="Estimated change over the next year"
          className={statClass}
        />
      </div>

      <div className="space-y-2 text-sm text-muted-foreground">
        <p>
          Values grow or depreciate from the valuation date at your annual rate.
          Update the stored value and date whenever you have a new valuation.
          These estimates are included in your net worth.
        </p>
        <p>
          Asset values below stay in their own currency. Totals use {currencyLabel}{" "}
          and daily FX rates.
          {summary?.fxAsOf
            ? ` FX reference date: ${summary.fxAsOf.slice(0, 10)}.`
            : ""}
        </p>
      </div>

      {rowsResult.status === "rejected" ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 p-5 text-sm"
        >
          Your stored assets could not be loaded. Please reload the page to try
          again.
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No assets yet"
          description="Add a property, vehicle, or other valuable with its value and valuation date to start estimating its contribution to your wealth."
          action={<AssetDialog currency={currency} />}
        />
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
          {assets.map((asset) => {
            const estimate = estimates.get(asset.id)
            return (
              <SectionCard
                key={asset.id}
                className="min-w-0"
                title={
                  <span className="[overflow-wrap:anywhere]">{asset.name}</span>
                }
                description={asset.currency === "EUR" ? "€" : asset.currency}
                action={
                  <AssetDialog
                    asset={asset}
                    currency={currency}
                    trigger={
                      <button
                        type="button"
                        className={buttonVariants({
                          variant: "ghost",
                          size: "icon",
                          className: "size-10",
                        })}
                        aria-label={`Edit ${asset.name}`}
                      >
                        <Pencil aria-hidden="true" />
                      </button>
                    }
                  />
                }
              >
                <dl className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1">
                    <dt className="text-xs text-muted-foreground">
                      Stored value
                    </dt>
                    <dd className={amountClass}>
                      {money(asset.valueMinor, asset.currency)}
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                      Valued on{" "}
                      <time dateTime={asset.valuationDate}>
                        {asset.valuationDate}
                      </time>
                    </dd>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <dt className="text-xs text-muted-foreground">
                      Annual rate
                    </dt>
                    <dd className={amountClass}>
                      {asset.annualChangePct > 0 ? "+" : ""}
                      {asset.annualChangePct.toLocaleString("en-US", {
                        maximumFractionDigits: 3,
                      })}
                      %
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                      {asset.annualChangePct < 0
                        ? "Depreciation"
                        : asset.annualChangePct > 0
                          ? "Expected growth"
                          : "No expected change"}
                    </dd>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <dt className="text-xs text-muted-foreground">
                      Estimated current value
                    </dt>
                    <dd className={amountClass}>
                      {estimate
                        ? money(estimate.estimatedValueMinor, asset.currency)
                        : "Unavailable"}
                    </dd>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <dt className="text-xs text-muted-foreground">
                      Estimated in one year
                    </dt>
                    <dd className={amountClass}>
                      {estimate
                        ? money(estimate.nextYearValueMinor, asset.currency)
                        : "Unavailable"}
                    </dd>
                  </div>
                  {asset.notes && (
                    <div className="min-w-0 space-y-1 border-t border-border pt-4 sm:col-span-2">
                      <dt className="text-xs text-muted-foreground">Notes</dt>
                      <dd className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                        {asset.notes}
                      </dd>
                    </div>
                  )}
                </dl>
              </SectionCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
