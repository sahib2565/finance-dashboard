import { ArrowLeftRight, Receipt, Wallet } from "lucide-react"

import { getOverview, getTopMerchants } from "@/app/actions/analytics"
import { getSettings } from "@/app/actions/settings"
import type { MerchantSpend, OverviewSummary, ObjectiveSectionData } from "@/lib/types"
import { getObjectiveSection } from "@/lib/server/objectives"
import { requireSession } from "@/lib/server/session"
import { ObjectivesSection } from "./objectives/ObjectivesSection"
import { formatCurrency, formatPercent, fromMinor } from "@/lib/money"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/states"
import { NetWorthChart, type NetWorthDatum } from "@/components/charts/NetWorthChart"
import { BudgetRing } from "@/components/charts/BudgetRing"

// Reads data → must be dynamic so the build never calls the DB.
export const dynamic = "force-dynamic"

const ZERO_OVERVIEW: OverviewSummary = {
  currency: "EUR",
  netWorthMinor: 0,
  cashMinor: 0,
  portfolioValueMinor: 0,
  assetsValueMinor: 0,
  monthSpendMinor: 0,
  monthIncomeMinor: 0,
  monthlyContributionMinor: 0,
  totalDebtMinor: 0,
  monthSpendDeltaPct: 0,
  netWorthSeries: [],
  monthlyCashflow: [],
}

function monthLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-US", { month: "short" })
}

export default async function OverviewPage() {
  await requireSession()
  let overview = ZERO_OVERVIEW
  let merchants: MerchantSpend[] = []
  let currency = "EUR"
  let loadError = false

  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
  } catch {
    // fall back to EUR base currency
  }

  try {
    overview = await getOverview()
    currency = overview.currency || currency
  } catch {
    loadError = true
  }

  try {
    merchants = await getTopMerchants(undefined, 6)
  } catch {
    merchants = []
  }

  const fmt = (minor: number) => formatCurrency(minor, currency)

  // Net-worth delta + sparkline derived from the series (no separate delta in the DTO).
  const series = overview.netWorthSeries ?? []
  const sparkline = series.map((p) => fromMinor(p.valueMinor))
  const firstNw = series[0]?.valueMinor
  const lastNw = series[series.length - 1]?.valueMinor
  const netWorthDelta =
    series.length > 1 && firstNw != null && lastNw != null && firstNw !== 0
      ? {
          value: formatPercent((lastNw - firstNw) / Math.abs(firstNw), 1),
          positive: lastNw >= firstNw,
          srLabel: "since start of period",
        }
      : undefined

  // Spend delta: a rise in spend is financially negative.
  const spendDelta = {
    value: formatPercent(Math.abs(overview.monthSpendDeltaPct), 1),
    positive: overview.monthSpendDeltaPct <= 0,
    srLabel: "vs last month",
  }

  // Chart shows per-month income − spending (cash flow), not a cumulative total.
  const nwChartData: NetWorthDatum[] = (overview.monthlyCashflow ?? []).map((p) => ({
    label: monthLabel(p.date),
    value: fromMinor(p.valueMinor),
  }))

  // Monthly budget: affordable = personal income − contribution; remaining = affordable − spent.
  const affordableMinor = overview.monthIncomeMinor - overview.monthlyContributionMinor
  const remainingToSpendMinor = affordableMinor - overview.monthSpendMinor
  const hasBudget = affordableMinor > 0
  const budgetDescription =
    overview.monthlyContributionMinor > 0
      ? `${fmt(overview.monthIncomeMinor)} income − ${fmt(overview.monthlyContributionMinor)}/mo contribution.`
      : `${fmt(overview.monthIncomeMinor)} income this month.`

  const isEmpty =
    !loadError &&
    overview.netWorthMinor === 0 &&
    overview.cashMinor === 0 &&
    overview.portfolioValueMinor === 0 &&
    overview.assetsValueMinor === 0 &&
    overview.monthSpendMinor === 0 &&
    overview.monthIncomeMinor === 0 &&
    overview.totalDebtMinor === 0 &&
    series.length === 0 &&
    merchants.length === 0

  let objectives: ObjectiveSectionData | null = null
  try {
    objectives = await getObjectiveSection(loadError ? null : overview, currency)
  } catch {
    // Goals remain independently manageable if their data or net-worth valuation fails.
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dashboard"
        title="Overview"
        description="Your net worth, cash, spending, portfolio, assets, and debt at a glance."
      />

      {loadError ? <p role="alert">Dashboard totals are unavailable. Check your assets, portfolio quotes, and exchange rates, then refresh.</p> : isEmpty ? (
        <EmptyState
          icon={Receipt}
          title="No data yet"
          description="Add your bank balance in Settings and import your holdings to populate your dashboard."
        />
      ) : (
        <>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(12.5rem,1fr))]">
            <StatCard
              label="Net worth"
              value={fmt(overview.netWorthMinor)}
              delta={netWorthDelta}
              sparkline={sparkline.length > 1 ? sparkline : undefined}
            />
            <StatCard label="Cash" value={fmt(overview.cashMinor)} />
            <StatCard label="Portfolio value" value={fmt(overview.portfolioValueMinor)} />
            <StatCard label="Assets (estimated)" value={fmt(overview.assetsValueMinor)} />
            <StatCard label="Total debt" value={fmt(overview.totalDebtMinor)} />
            <StatCard
              label="Monthly spend"
              value={fmt(overview.monthSpendMinor)}
              delta={spendDelta}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard title="Safe to spend this month" description={budgetDescription}>
              {hasBudget ? (
                <BudgetRing
                  spentMinor={overview.monthSpendMinor}
                  affordableMinor={affordableMinor}
                  remainingMinor={remainingToSpendMinor}
                  currency={currency}
                />
              ) : (
                <EmptyState
                  icon={Wallet}
                  title="No budget yet"
                  description="Set a monthly contribution in Settings and import this month's income to see what's safe to spend."
                />
              )}
            </SectionCard>

            <SectionCard
              title="Investments over time"
              description="Income minus spending, each month."
              className="lg:col-span-2"
            >
              <NetWorthChart data={nwChartData} currency={currency} />
            </SectionCard>
          </div>

          <SectionCard
            title="Recent activity"
            description="Your most frequent merchants this period."
            noBodyPadding
          >
            {merchants.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState
                  icon={ArrowLeftRight}
                  title="No activity yet"
                  description="Imported transactions will appear here."
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {merchants.map((m) => (
                  <li
                    key={m.description}
                    className="flex items-center justify-between gap-4 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {m.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {m.count} {m.count === 1 ? "transaction" : "transactions"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular text-foreground">
                      {fmt(m.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
      <ObjectivesSection data={objectives} baseCurrency={currency} currentYear={new Date().getUTCFullYear()} />
    </div>
  )
}
