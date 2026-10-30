import { requireSession } from '@/lib/server/session';
import { Pencil, Wallet } from "lucide-react"

import { getPortfolio } from "@/app/actions/portfolio"
import { getSettings } from "@/app/actions/settings"
import type { PortfolioSummary } from "@/lib/types"
import { formatCurrency, formatPercent, fromMinor } from "@/lib/money"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { DeltaBadge } from "@/components/ui/delta-badge"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState } from "@/components/states"
import { AllocationDonut, type AllocationDonutDatum } from "@/components/charts/AllocationDonut"
import { HoldingDialog } from "./HoldingDialog"
import { RefreshPricesButton } from "./RefreshPricesButton"

export const dynamic = "force-dynamic"

const ZERO_PORTFOLIO: PortfolioSummary = {
  currency: "EUR",
  asOf: null,
  totalValueMinor: 0,
  totalCostMinor: 0,
  totalGainMinor: 0,
  totalGainPct: 0,
  holdings: [],
  allocation: [],
}

function asOfLabel(iso: string | null): string {
  if (!iso) return "never"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

export default async function PortfolioPage() {
  await requireSession();
  let loadError = false
  let portfolio = ZERO_PORTFOLIO
  let currency = "EUR"

  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
  } catch {
    /* default EUR */
  }

  try {
    portfolio = await getPortfolio()
    currency = portfolio.currency || currency
  } catch {
    portfolio = ZERO_PORTFOLIO
    loadError = true
  }

  const fmt = (minor: number) => formatCurrency(minor, currency)
  const { holdings, allocation } = portfolio
  const anyStale = holdings.some((h) => h.stale)

  const allocData: AllocationDonutDatum[] = allocation.map((a) => ({
    label: a.label,
    value: fromMinor(a.valueMinor),
    formatted: fmt(a.valueMinor),
    pct: a.pct,
  }))

  const totalGainDelta = {
    value: formatPercent(Math.abs(portfolio.totalGainPct), 2),
    positive: portfolio.totalGainMinor >= 0,
    srLabel: "total return",
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Investments"
        title="Portfolio"
        description="Your holdings, valuations, and allocation."
        actions={
          <div className="flex items-center gap-2">
            <HoldingDialog currency={currency} />
            <RefreshPricesButton />
          </div>
        }
      />

      {loadError ? (
        <div role="alert" className="rounded-xl border border-destructive/40 p-5">
          Portfolio valuation is unavailable. Quotes or exchange rates could not be loaded. Try Refresh prices again shortly.
        </div>
      ) : holdings.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No holdings yet"
          description="Import your stock positions (ticker, quantity, medium price, exchange) from the Import page, or add one manually."
          action={<HoldingDialog currency={currency} />}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Market value" value={fmt(portfolio.totalValueMinor)} />
            <StatCard label="Cost basis" value={fmt(portfolio.totalCostMinor)} />
            <StatCard
              label="Total gain / loss"
              value={fmt(portfolio.totalGainMinor)}
              delta={totalGainDelta}
            />
            <StatCard
              label="Priced as of"
              value={asOfLabel(portfolio.asOf)}
              footnote={anyStale ? "Some prices are stale" : "Prices are current"}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard
              title="Holdings"
              description={`Values and gains in ${currency}; price shown in its trading currency.${portfolio.fxAsOf ? ` FX reference date: ${portfolio.fxAsOf} (daily rates).` : ""}`}
              className="lg:col-span-2"
              noBodyPadding
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticker</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Market value</TableHead>
                    <TableHead className="text-right">Gain / loss</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Edit</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holdings.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{h.ticker}</span>
                          {h.exchange && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {h.exchange}
                            </span>
                          )}
                          {h.stale && (
                            <Badge variant="outline" className="text-[10px]">
                              stale
                            </Badge>
                          )}
                        </div>
                        {h.name && (
                          <p className="truncate text-xs text-muted-foreground">{h.name}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular">{h.quantity}</TableCell>
                      <TableCell className="text-right tabular">{fmt(h.baseCostBasisMinor)}</TableCell>
                      <TableCell className="text-right tabular">
                        {h.priceMinor != null ? formatCurrency(h.priceMinor, h.priceCurrency) : "—"}
                        <span className="ml-1 text-xs text-muted-foreground">{h.priceCurrency}</span>
                      </TableCell>
                      <TableCell className="text-right tabular font-medium text-foreground">
                        {fmt(h.marketValueMinor)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="tabular text-foreground">{fmt(h.gainMinor)}</span>
                          <DeltaBadge
                            value={formatPercent(Math.abs(h.gainPct), 1)}
                            positive={h.gainMinor >= 0}
                            srLabel={`${h.ticker} return`}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <HoldingDialog
                          holding={h}
                          currency={currency}
                          trigger={
                            <button
                              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                              aria-label={`Edit ${h.ticker}`}
                            >
                              <Pencil />
                            </button>
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </SectionCard>

            <SectionCard
              title="Allocation"
              description="By market value."
            >
              <AllocationDonut
                data={allocData}
                centerLabel={portfolio.totalValueMinor > 0 ? fmt(portfolio.totalValueMinor) : undefined}
                centerSub={portfolio.totalValueMinor > 0 ? "total value" : undefined}
              />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  )
}
