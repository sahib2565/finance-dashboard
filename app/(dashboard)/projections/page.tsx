import { requireSession } from '@/lib/server/session';
import { getSettings } from "@/app/actions/settings"
import { getPortfolio } from "@/app/actions/portfolio"
import { listScenarios } from "@/app/actions/projections"
import { listFreedomScenarios } from "@/app/actions/freedom-date"
import type { FreedomScenario } from "@/lib/freedom-date"
import type { ProjectionScenarioView } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { ProjectionTools } from "./ProjectionTools"

export const dynamic = "force-dynamic"

export default async function ProjectionsPage() {
  await requireSession();
  let currency = "EUR"
  let annualReturnPct = 7
  let monthlyContributionMinor = 0
  let valuationError = false
  let currentValueMinor = 0
  let scenarios: ProjectionScenarioView[] = []
  let freedomScenarios: FreedomScenario[] = []
  let freedomScenariosUnavailable = false

  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
    annualReturnPct = settings.defaultReturnPct ?? 7
    monthlyContributionMinor = settings.defaultContributionMinor ?? 0
  } catch {
    /* fall back to sane defaults */
  }

  try {
    const portfolio = await getPortfolio()
    currentValueMinor = portfolio.totalValueMinor
    currency = portfolio.currency || currency
  } catch {
    valuationError = true
  }

  try {
    scenarios = await listScenarios()
  } catch {
    scenarios = []
  }

  try {
    freedomScenarios = await listFreedomScenarios()
  } catch {
    freedomScenariosUnavailable = true
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Planning"
        title="Projections"
        description="Plan your financial freedom and explore how your portfolio could grow."
      />

      <ProjectionTools
        currency={currency}
        defaults={{
          currentValueMinor,
          annualReturnPct,
          monthlyContributionMinor,
          horizonYears: 20,
        }}
        scenarios={scenarios}
        valuationError={valuationError}
        freedomScenarios={freedomScenarios}
        freedomScenariosUnavailable={freedomScenariosUnavailable}
        startMonth={new Date().toISOString().slice(0, 7)}
      />
    </div>
  )
}
