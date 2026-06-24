import { Landmark, Pencil } from "lucide-react"

import { listDebts } from "@/app/actions/debts"
import { getSettings } from "@/app/actions/settings"
import type { DebtType, DebtView } from "@/lib/types"
import { formatCurrency } from "@/lib/money"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/states"
import { DebtDialog } from "./DebtDialog"

export const dynamic = "force-dynamic"

const TYPE_LABEL: Record<DebtType, string> = {
  credit_card: "Credit card",
  loan: "Loan",
  mortgage: "Mortgage",
  other: "Other",
}

function payoffLabel(debt: DebtView): string {
  if (debt.monthsToPayoff == null) return "Never at this payment"
  if (debt.payoffDate) {
    const d = new Date(debt.payoffDate)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", { month: "short", year: "numeric" })
    }
  }
  return `${debt.monthsToPayoff} mo`
}

export default async function DebtPage() {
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
  const totalBalance = debts.reduce((s, d) => s + d.balanceMinor, 0)
  const totalMinPayment = debts.reduce((s, d) => s + d.minPaymentMinor, 0)
  const totalMonthlyInterest = debts.reduce((s, d) => s + d.monthlyInterestMinor, 0)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Liabilities"
        title="Debt"
        description="Track balances, rates, and payoff timelines."
        actions={<DebtDialog currency={currency} />}
      />

      {debts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No debts tracked"
          description="Add a credit card, loan, or mortgage to see payoff projections and monthly interest."
          action={<DebtDialog currency={currency} />}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Total balance" value={fmt(totalBalance)} />
            <StatCard label="Monthly minimum" value={fmt(totalMinPayment)} />
            <StatCard label="Monthly interest" value={fmt(totalMonthlyInterest)} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {debts.map((debt) => (
              <SectionCard
                key={debt.id}
                title={
                  <span className="flex items-center gap-2">
                    {debt.name}
                    <Badge variant="outline" className="text-[10px]">
                      {TYPE_LABEL[debt.type]}
                    </Badge>
                  </span>
                }
                action={
                  <DebtDialog
                    debt={debt}
                    currency={currency}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${debt.name}`}>
                        <Pencil />
                      </Button>
                    }
                  />
                }
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Balance</dt>
                    <dd className="font-heading text-xl font-bold tabular text-foreground">
                      {fmt(debt.balanceMinor)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">APR</dt>
                    <dd className="font-heading text-xl font-bold tabular text-foreground">
                      {debt.apr.toFixed(2)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Min. payment</dt>
                    <dd className="tabular text-foreground">{fmt(debt.minPaymentMinor)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Monthly interest</dt>
                    <dd className="tabular text-foreground">{fmt(debt.monthlyInterestMinor)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Payoff</dt>
                    <dd className="text-foreground">{payoffLabel(debt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Total interest</dt>
                    <dd className="tabular text-foreground">{fmt(debt.totalInterestMinor)}</dd>
                  </div>
                </dl>
                {debt.dueDay != null && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Payment due on day {debt.dueDay} of each month.
                  </p>
                )}
              </SectionCard>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
