import { requireSession } from '@/lib/server/session';
import { getSettings } from "@/app/actions/settings"
import { getPortfolio } from "@/app/actions/portfolio"
import { listScenarios } from "@/app/actions/projections"
import type { ProjectionScenarioView } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { ProjectionWorkbench } from "./ProjectionWorkbench"

export const dynamic = "force-dynamic"

export default async function ProjectionsPage() {
  await requireSession();
  let currency = "EUR"
  let annualReturnPct = 7
  let monthlyContributionMinor = 0
  let valuationError = false
  let currentValueMinor = 0
  let scenarios: ProjectionScenarioView[] = []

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

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Planning"
        title="Projections"
        description="Model how your portfolio could grow with steady contributions and returns."
      />

      {valuationError ? <p role="alert">Portfolio valuation is unavailable. Refresh portfolio prices and try again.</p> : <ProjectionWorkbench
        currency={currency}
        defaults={{
          currentValueMinor,
          annualReturnPct,
          monthlyContributionMinor,
          horizonYears: 20,
        }}
        scenarios={scenarios}
      />}
    </div>
  )
}
