import { requireSession } from '@/lib/server/session';
import { Landmark, Pencil } from "lucide-react"

import { listDebts } from "@/app/actions/debts"
import { getSettings } from "@/app/actions/settings"
import type { DebtView } from "@/lib/types"
import { formatCurrency } from "@/lib/money"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { buttonVariants } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { EmptyState } from "@/components/states"
import { DebtDialog } from "./DebtDialog"

export const dynamic = "force-dynamic"

function payoffLabel(debt: DebtView): string {
  if (debt.remainingMinor <= 0) return "Paid off"
  if (!debt.payoffDate) return "—"
  const d = new Date(debt.payoffDate)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" })
}

export default async function DebtPage() {
  await requireSession();
  let debts: DebtView[] = []
  let currency = "EUR"

  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
  } catch {
    /* default EUR */
  }

  try {
    debts = await listDebts()
  } catch {
    debts = []
  }

  const fmt = (minor: number) => formatCurrency(minor, currency)
  const totalRemaining = debts.reduce((s, d) => s + d.remainingMinor, 0)
  const totalMonthly = debts.reduce((s, d) => s + (d.remainingMinor > 0 ? d.monthlyPaymentMinor : 0), 0)
  const totalInterest = debts.reduce((s, d) => s + d.totalInterestMinor, 0)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Liabilities"
        title="Debt"
        description="Track each loan through recorded debt payments. Progress advances when you link expense transactions, including partial payments."
        actions={<DebtDialog currency={currency} />}
      />

      {debts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No debts tracked"
          description="Add a loan with its monthly payment, TAEG, and months left to see the total and payoff progress."
          action={<DebtDialog currency={currency} />}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Total remaining" value={fmt(totalRemaining)} />
            <StatCard label="Monthly payments" value={fmt(totalMonthly)} />
            <StatCard label="Total interest" value={fmt(totalInterest)} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {debts.map((debt) => {
              const pct = Math.round(debt.completionPct * 100)
              const fmt = (minor: number) => formatCurrency(minor, debt.currency)
              return (
                <SectionCard
                  key={debt.id}
                  title={debt.name}
                  action={
                    <DebtDialog
                      debt={debt}
                      currency={currency}
                      trigger={
                        <button
                          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                          aria-label={`Edit ${debt.name}`}
                        >
                          <Pencil />
                        </button>
                      }
                    />
                  }
                >
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          {debt.monthsPaid} of {debt.monthsTotal} installments covered
                        </span>
                        <span className="text-sm font-medium tabular text-foreground">
                          {pct}% paid
                        </span>
                      </div>
                      <Progress value={pct} aria-label={`${pct}% paid off`} />
                      <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                        <span className="tabular">{fmt(debt.paidMinor)} paid</span>
                        <span className="tabular">{fmt(debt.remainingMinor)} left</span>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Monthly payment</dt>
                        <dd className="font-heading text-xl font-bold tabular text-foreground">
                          {fmt(debt.monthlyPaymentMinor)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">TAEG</dt>
                        <dd className="font-heading text-xl font-bold tabular text-foreground">
                          {debt.taeg.toFixed(2)}%
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Total sum</dt>
                        <dd className="tabular text-foreground">{fmt(debt.totalSumMinor)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Of which interest</dt>
                        <dd className="tabular text-foreground">{fmt(debt.totalInterestMinor)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Months left</dt>
                        <dd className="tabular text-foreground">{debt.monthsRemaining}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Estimated payoff</dt>
                        <dd className="text-foreground">{payoffLabel(debt)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Recorded linked payments</dt>
                        <dd className="tabular text-foreground">{fmt(debt.linkedPaidMinor)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Opening progress</dt>
                        <dd className="tabular text-foreground">{fmt(debt.openingPaidMinor)}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-xs text-muted-foreground">Payment tracking starts</dt>
                        <dd className="tabular text-foreground">{debt.paymentTrackingStartDate}</dd>
                      </div>
                    </dl>
                    <p className="text-xs text-muted-foreground">
                      Opening progress preserves estimated payments from before transaction tracking began.
                      {debt.remainingMinor > 0 && " Months left and estimated payoff assume continued monthly payments. Time passing alone does not reduce the balance."}
                    </p>
                  </div>
                </SectionCard>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
