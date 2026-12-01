"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { FreedomScenario } from "@/lib/freedom-date";
import { FreedomDateCalculator } from "./FreedomDateCalculator";
import {
  ProjectionWorkbench,
  type ProjectionWorkbenchProps,
} from "./ProjectionWorkbench";

export function ProjectionTools({
  currency,
  defaults,
  scenarios,
  valuationError,
  freedomScenarios,
  freedomScenariosUnavailable,
  startMonth,
}: ProjectionWorkbenchProps & {
  valuationError: boolean;
  freedomScenarios: FreedomScenario[];
  freedomScenariosUnavailable: boolean;
  startMonth: string;
}) {
  const [tool, setTool] = useState<"freedom" | "growth">("freedom");
  return (
    <div className="space-y-6">
      <div
        role="group"
        aria-label="Projection calculator"
        className="flex w-fit flex-wrap gap-1 rounded-xl border border-border bg-secondary p-1"
      >
        <Button
          variant={tool === "freedom" ? "default" : "ghost"}
          aria-pressed={tool === "freedom"}
          onClick={() => setTool("freedom")}
        >
          Freedom date
        </Button>
        <Button
          variant={tool === "growth" ? "default" : "ghost"}
          aria-pressed={tool === "growth"}
          onClick={() => setTool("growth")}
        >
          Portfolio growth
        </Button>
      </div>
      <div hidden={tool !== "freedom"}>
        <FreedomDateCalculator
          active={tool === "freedom"}
          currency={currency}
          portfolioValueMinor={
            valuationError ? null : defaults.currentValueMinor
          }
          defaultContributionMinor={defaults.monthlyContributionMinor}
          defaultReturnPct={defaults.annualReturnPct}
          startMonth={startMonth}
          scenarios={freedomScenarios}
          scenariosUnavailable={freedomScenariosUnavailable}
        />
      </div>
      <div hidden={tool !== "growth"}>
        {valuationError ? (
          <p role="alert">
            Portfolio valuation is unavailable. Refresh portfolio prices and try
            again.
          </p>
        ) : (
          <ProjectionWorkbench
            active={tool === "growth"}
            currency={currency}
            defaults={defaults}
            scenarios={scenarios}
          />
        )}
      </div>
    </div>
  );
}
