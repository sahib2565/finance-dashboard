"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Save } from "lucide-react"
import { toast } from "sonner"

import {
  deleteScenario,
  getProjection,
  saveScenario,
} from "@/app/actions/projections"
import type {
  ProjectionInput,
  ProjectionResult,
  ProjectionScenarioView,
} from "@/lib/types"
import { SectionCard } from "@/components/ui/section-card"
import { StatCard } from "@/components/ui/stat-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ProjectionChart, type ProjectionDatum } from "@/components/charts/ProjectionChart"

export type ProjectionWorkbenchProps = {
  currency: string
  /** Seed defaults (current portfolio value + settings). */
  defaults: {
    currentValueMinor: number
    annualReturnPct: number
    monthlyContributionMinor: number
    horizonYears: number
  }
  scenarios: ProjectionScenarioView[]
}

/** Format integer minor units to a full currency string on the client. */
function useMoney(currency: string) {
  const nf = React.useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency]
  )
  return React.useCallback((minor: number) => nf.format(minor / 100), [nf])
}

export function ProjectionWorkbench({
  currency,
  defaults,
  scenarios,
}: ProjectionWorkbenchProps) {
  const router = useRouter()
  const fmt = useMoney(currency)
  const [isPending, startTransition] = React.useTransition()
  const [isSaving, startSaving] = React.useTransition()

  const [currentMajor, setCurrentMajor] = React.useState(
    String(defaults.currentValueMinor / 100)
  )
  const [annualReturnPct, setAnnualReturnPct] = React.useState(
    defaults.annualReturnPct
  )
  const [contributionMajor, setContributionMajor] = React.useState(
    String(defaults.monthlyContributionMinor / 100)
  )
  const [horizonYears, setHorizonYears] = React.useState(defaults.horizonYears)
  const [result, setResult] = React.useState<ProjectionResult | null>(null)
  const [scenarioName, setScenarioName] = React.useState("")

  const buildInput = React.useCallback(
    (): ProjectionInput => ({
      currentValueMinor: Math.round((Number.parseFloat(currentMajor) || 0) * 100),
      annualReturnPct,
      monthlyContributionMinor: Math.round(
        (Number.parseFloat(contributionMajor) || 0) * 100
      ),
      horizonYears,
    }),
    [currentMajor, annualReturnPct, contributionMajor, horizonYears]
  )

  // Recompute whenever inputs change (debounced via a transition).
  React.useEffect(() => {
    const input = buildInput()
    startTransition(async () => {
      try {
        setResult(await getProjection(input))
      } catch {
        toast.error("Couldn't compute the projection.")
      }
    })
  }, [buildInput])

  const chartData: ProjectionDatum[] = (result?.points ?? []).map((p) => ({
    label: `Y${p.year}`,
    value: p.valueMinor / 100,
    contributed: p.contributedMinor / 100,
  }))

  function applyScenario(s: ProjectionScenarioView) {
    setCurrentMajor(String(s.currentValueMinor / 100))
    setAnnualReturnPct(s.annualReturnPct)
    setContributionMajor(String(s.monthlyContributionMinor / 100))
    setHorizonYears(s.horizonYears)
  }

  function onSave() {
    if (!scenarioName.trim()) {
      toast.error("Name the scenario before saving")
      return
    }
    startSaving(async () => {
      try {
        await saveScenario({ ...buildInput(), name: scenarioName.trim() })
        toast.success("Scenario saved")
        setScenarioName("")
        router.refresh()
      } catch {
        toast.error("Couldn't save the scenario.")
      }
    })
  }

  function onDelete(id: string) {
    startSaving(async () => {
      try {
        await deleteScenario(id)
        toast.success("Scenario deleted")
        router.refresh()
      } catch {
        toast.error("Couldn't delete the scenario.")
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard
          title="Assumptions"
          description="Adjust to model your future portfolio."
        >
          <div className="space-y-5">
            <div className="grid gap-2">
              <Label htmlFor="proj-current">Current value ({currency})</Label>
              <Input
                id="proj-current"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={currentMajor}
                onChange={(e) => setCurrentMajor(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="proj-return">Annual return</Label>
                <span className="text-sm font-medium tabular text-foreground">
                  {annualReturnPct.toFixed(1)}%
                </span>
              </div>
              <input
                id="proj-return"
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={annualReturnPct}
                onChange={(e) => setAnnualReturnPct(Number(e.target.value))}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[var(--primary)]"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="proj-contribution">Monthly contribution ({currency})</Label>
              <Input
                id="proj-contribution"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={contributionMajor}
                onChange={(e) => setContributionMajor(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="proj-horizon">Horizon</Label>
                <span className="text-sm font-medium tabular text-foreground">
                  {horizonYears} {horizonYears === 1 ? "year" : "years"}
                </span>
              </div>
              <input
                id="proj-horizon"
                type="range"
                min={1}
                max={40}
                step={1}
                value={horizonYears}
                onChange={(e) => setHorizonYears(Number(e.target.value))}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[var(--primary)]"
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Projected growth"
          description={isPending ? "Calculating…" : "Value vs contributed capital."}
          className="lg:col-span-2"
        >
          <ProjectionChart data={chartData} currency={currency} />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Final value"
          value={result ? fmt(result.finalValueMinor) : fmt(0)}
        />
        <StatCard
          label="Total contributed"
          value={result ? fmt(result.totalContributedMinor) : fmt(0)}
        />
        <StatCard
          label="Total growth"
          value={result ? fmt(result.totalGrowthMinor) : fmt(0)}
          delta={
            result && result.totalContributedMinor > 0
              ? {
                  value:
                    (
                      (result.totalGrowthMinor / result.totalContributedMinor) *
                      100
                    ).toFixed(1) + "%",
                  positive: result.totalGrowthMinor >= 0,
                  srLabel: "growth over contributions",
                }
              : undefined
          }
        />
      </div>

      <SectionCard
        title="Scenarios"
        description="Save the current assumptions to compare later."
        action={
          <div className="flex items-center gap-2">
            <Input
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario name"
              className="h-8 w-44"
            />
            <Button size="sm" onClick={onSave} disabled={isSaving}>
              <Save />
              Save
            </Button>
          </div>
        }
        noBodyPadding
      >
        {scenarios.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            No saved scenarios yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {scenarios.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {s.name}
                  </p>
                  <p className="text-xs text-muted-foreground tabular">
                    {fmt(s.currentValueMinor)} start · {s.annualReturnPct}% · {fmt(s.monthlyContributionMinor)}/mo · {s.horizonYears}y
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => applyScenario(s)}>
                  Load
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(s.id)}
                  disabled={isSaving}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
