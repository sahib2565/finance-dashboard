import { requireSession } from '@/lib/server/session';
import { PieChart as PieChartIcon, Store } from "lucide-react"

import {
  getSpendByCategory,
  getSpendTrend,
  getTopMerchants,
  getTransactionMonths,
} from "@/app/actions/analytics"
import { getSettings } from "@/app/actions/settings"
import type { CategorySpend, MerchantSpend, SpendTrendPoint } from "@/lib/types"
import { formatCurrency, formatPercent, fromMinor } from "@/lib/money"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { EmptyState } from "@/components/states"
import { CategoryDonut, type CategoryDonutDatum } from "@/components/charts/CategoryDonut"
import { SpendTrendChart, type SpendTrendDatum } from "@/components/charts/SpendTrendChart"
import { chartColor } from "@/components/charts/chart-tokens"
import { PeriodPicker } from "./PeriodPicker"
import { spendingPeriod } from "@/lib/spending-period"

export const dynamic = "force-dynamic"

function periodLabel(period: string): string {
  // period is like "2026-03"; render "Mar 2026".
  const [y, m] = period.split("-")
  const month = Number(m)
  if (!y || Number.isNaN(month)) return period
  const d = new Date(Number(y), month - 1, 1)
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" })
}

export default async function SpendingPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>
}) {
  await requireSession();
  const sp = await searchParams

  let currency = "EUR"
  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
  } catch {
    /* default EUR */
  }

  let months: string[] = []
  try {
    months = await getTransactionMonths()
  } catch {
    months = []
  }

  const period = spendingPeriod(sp, months)
  const { range, label } = period

  let categories: CategorySpend[] = []
  let trend: SpendTrendPoint[] = []
  let merchants: MerchantSpend[] = []

  try {
    categories = await getSpendByCategory(range)
  } catch {
    categories = []
  }
  try {
    trend = await getSpendTrend(period.mode === "year" ? range : undefined)
  } catch {
    trend = []
  }
  try {
    merchants = await getTopMerchants(range, 10)
  } catch {
    merchants = []
  }

  const fmt = (minor: number) => formatCurrency(minor, currency)
  const totalMinor = categories.reduce((sum, c) => sum + c.amountMinor, 0)

  const donutData: CategoryDonutDatum[] = categories.map((c, i) => ({
    name: c.name,
    value: fromMinor(c.amountMinor),
    color: c.color ?? chartColor(i),
    formatted: fmt(c.amountMinor),
    pct: c.pct,
  }))

  const trendData: SpendTrendDatum[] = trend.map((t) => ({
    label: periodLabel(t.period),
    spend: fromMinor(t.spendMinor),
    income: fromMinor(t.incomeMinor),
  }))

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Analytics"
        title="Spending"
        description="Where your money goes — by category, over time, and by merchant."
        actions={<PeriodPicker months={months} mode={period.mode} value={period.value} currentYear={new Date().getFullYear()} />}
      />

      {months.length === 0 ? (
        <EmptyState
          icon={PieChartIcon}
          title="No spending to analyze"
          description="Import transactions to see category breakdowns, trends, and your top merchants."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <SectionCard
              title="By category"
              description={`Share of spend in ${label}.`}
              className="lg:col-span-2"
            >
              {categories.length === 0 ? (
                <div className="py-6">
                  <EmptyState title="No spend this period" />
                </div>
              ) : (
                <CategoryDonut
                  data={donutData}
                  centerLabel={totalMinor > 0 ? fmt(totalMinor) : undefined}
                  centerSub={totalMinor > 0 ? "total spend" : undefined}
                />
              )}
            </SectionCard>

            <SectionCard
              title="Category breakdown"
              description={`Ranked by amount in ${label}.`}
              className="lg:col-span-3"
              noBodyPadding
            >
              {categories.length === 0 ? (
                <div className="px-5 pb-5">
                  <EmptyState title="No categorized spend this period" />
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {categories.map((c, i) => (
                    <li
                      key={c.categoryId ?? c.name}
                      className="flex items-center gap-3 px-5 py-3"
                    >
                      <span
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: c.color ?? chartColor(i) }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                        {c.name}
                      </span>
                      <span className="w-14 shrink-0 text-right text-xs text-muted-foreground tabular">
                        {formatPercent(c.pct, 1)}
                      </span>
                      <span className="w-28 shrink-0 text-right text-sm font-medium text-foreground tabular">
                        {fmt(c.amountMinor)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="Spend vs income"
            description={period.mode === "year" ? `Monthly totals for ${label}.` : "Monthly totals across the available history."}
          >
            <SpendTrendChart data={trendData} currency={currency} />
          </SectionCard>

          <SectionCard
            title="Top merchants"
            description={`Highest spend by payee in ${label}.`}
            noBodyPadding
          >
            {merchants.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState icon={Store} title="No merchant data this period" />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {merchants.map((m, i) => (
                  <li key={m.description} className="flex items-center gap-4 px-5 py-3">
                    <span className="w-6 shrink-0 text-sm text-muted-foreground tabular">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {m.description}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {m.count} {m.count === 1 ? "transaction" : "transactions"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-foreground tabular">
                      {fmt(m.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  )
}
