import { Check, Info, Target } from "lucide-react";

import type { ObjectiveSectionData, ObjectiveView } from "@/lib/types";
import { formatCurrency } from "@/lib/money";
import { OBJECTIVE_LABELS } from "@/lib/objectives";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/ui/section-card";
import { ObjectiveDialog } from "./ObjectiveDialog";

type ObjectivesSectionProps = {
  data: ObjectiveSectionData | null;
  baseCurrency: string;
  currentYear: number;
};

export function ObjectivesSection({
  data,
  baseCurrency,
  currentYear,
}: ObjectivesSectionProps) {
  const year = data?.currentYear ?? currentYear;
  const currency = data?.currency ?? baseCurrency;
  const completed =
    data?.objectives.filter((goal) => goal.status === "completed") ?? [];
  const hasUnavailableValues = data?.objectives.some(
    (goal) =>
      (goal.status === "active" || goal.status === "upcoming") &&
      goal.currentValueMinor == null,
  );

  return (
    <section aria-labelledby="objectives-heading" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2
            id="objectives-heading"
            className="flex items-center gap-2 font-heading text-lg font-semibold"
          >
            <Target className="size-5 text-primary" aria-hidden="true" />{" "}
            Objectives
          </h2>
          <p className="text-sm text-muted-foreground">
            Your yearly milestones and lifetime financial goals.
          </p>
        </div>
        <ObjectiveDialog baseCurrency={currency} currentYear={year} />
      </div>

      {data === null ? (
        <p
          role="alert"
          className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground"
        >
          Saved goals couldn’t be loaded. Refresh Overview to try again. You can
          still add a goal.
        </p>
      ) : (
        <>
          {hasUnavailableValues && (
            <p className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Current values are unavailable for some goals. Your saved goals
              and completion records are still available to manage.
            </p>
          )}
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
            {(["yearly", "lifetime"] as const).map((scope) => {
              const goals = data.objectives.filter(
                (goal) => goal.scope === scope && goal.status !== "completed",
              );
              return (
                <SectionCard
                  key={scope}
                  title={scope === "yearly" ? "Yearly" : "Lifetime"}
                  description={
                    scope === "yearly"
                      ? "Balance targets for a selected calendar year."
                      : "Financial targets with no deadline."
                  }
                  className="min-w-0"
                  contentClassName="space-y-4"
                >
                  <ObjectiveDialog
                    baseCurrency={currency}
                    currentYear={year}
                    defaultScope={scope}
                  />
                  {goals.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                      {scope === "yearly"
                        ? "No open yearly goals. Set a milestone for this year or a future year."
                        : "No open lifetime goals. Add a long-term target to work toward."}
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {goals.map((goal) => (
                        <ObjectiveCard
                          key={goal.id}
                          goal={goal}
                          baseCurrency={currency}
                          currentYear={year}
                        />
                      ))}
                    </ul>
                  )}
                </SectionCard>
              );
            })}
          </div>
          <details className="group rounded-2xl border border-border bg-card text-card-foreground">
            <summary className="min-h-12 cursor-pointer rounded-2xl px-5 py-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Completed goals ({completed.length})
            </summary>
            <div className="px-5 pb-5">
              {completed.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Goals with a recorded completion will appear here.
                </p>
              ) : (
                <ul className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
                  {completed.map((goal) => (
                    <ObjectiveCard
                      key={goal.id}
                      goal={goal}
                      baseCurrency={currency}
                      currentYear={year}
                    />
                  ))}
                </ul>
              )}
            </div>
          </details>
        </>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Completion is recorded when you check Overview with an available value:
        total debt at or below its target, or net worth, portfolio or cash at or
        above its target. Debt progress uses the starting balance saved at the
        first eligible Overview observation. Yearly goals must be checked during
        their selected calendar year. Completion is not inferred retroactively;
        an ended year without a recorded completion is marked expired.
      </p>
    </section>
  );
}

function ObjectiveCard({
  goal,
  baseCurrency,
  currentYear,
}: {
  goal: ObjectiveView;
  baseCurrency: string;
  currentYear: number;
}) {
  const completed = goal.status === "completed";
  const expired = goal.status === "expired";
  const isDebt = goal.metric === "debt";
  const metricLabel = OBJECTIVE_LABELS[goal.metric];
  const showCurrent = !expired && !completed;
  const progress = completed
    ? 100
    : showCurrent &&
        goal.progressPct != null &&
        Number.isFinite(goal.progressPct)
      ? Math.min(100, Math.max(0, goal.progressPct))
      : null;
  const amount = (minor: number) => formatCurrency(minor, goal.currency);
  const statusLabel = {
    active: "Active",
    upcoming: "Upcoming",
    expired: "Expired",
    completed: "Completed",
  }[goal.status];
  const statusClassName = {
    active:
      "bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300",
    upcoming:
      "bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300",
    expired: "bg-muted text-muted-foreground",
    completed: "bg-muted text-muted-foreground",
  }[goal.status];
  const completionDate = goal.completedAt ? new Date(goal.completedAt) : null;
  const dateLabel =
    completionDate && Number.isFinite(completionDate.getTime())
      ? new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(completionDate)
      : null;

  return (
    <li className="min-w-0 space-y-3 rounded-xl border border-border bg-background/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-32">
          <h4 className="text-sm font-medium [overflow-wrap:anywhere]">
            {goal.name}
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            {goal.scope === "yearly"
              ? `Yearly · ${goal.year}`
              : "Lifetime · No deadline"}
          </p>
        </div>
        <ObjectiveDialog
          objective={goal}
          baseCurrency={baseCurrency}
          currentYear={currentYear}
        />
      </div>
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">
          {isDebt ? "Remaining total debt target" : `${metricLabel} target`}
        </p>
        <p className="font-heading text-xl font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
          {amount(goal.targetMinor)}
        </p>
        <p className="text-xs text-muted-foreground">
          {isDebt
            ? "Reach this balance or lower."
            : "Reach this balance or higher."}
        </p>
      </div>
      {isDebt && goal.startingValueMinor != null && (
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          Starting debt balance:{" "}
          <span className="tabular-nums">
            {amount(goal.startingValueMinor)}
          </span>{" "}
          · Saved at the first eligible Overview observation.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${statusClassName}`}
        >
          {completed && (
            <Check className="size-3 text-primary" aria-hidden="true" />
          )}
          {statusLabel}
        </span>
        {progress != null && (
          <span className="tabular-nums text-muted-foreground">
            {new Intl.NumberFormat("en-US", {
              maximumFractionDigits: 1,
            }).format(progress)}
            %
          </span>
        )}
      </div>
      {progress != null && (
        <Progress
          value={progress}
          aria-label={`${goal.name}: ${isDebt ? "debt repayment" : `${metricLabel.toLowerCase()} target`} progress`}
        />
      )}
      {completed ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            Completion recorded:{" "}
            {dateLabel ? (
              <time dateTime={goal.completedAt!}>{dateLabel} (UTC)</time>
            ) : (
              "Date unavailable"
            )}
          </p>
          <p className="[overflow-wrap:anywhere]">
            {isDebt ? "Total debt at completion" : `${metricLabel} reached`}:{" "}
            <span className="font-medium tabular-nums text-foreground">
              {goal.completedValueMinor != null
                ? amount(goal.completedValueMinor)
                : "Unavailable"}
            </span>
          </p>
        </div>
      ) : expired ? (
        <p className="text-xs text-muted-foreground">
          Year ended without a recorded completion. Historical progress is
          unavailable.
        </p>
      ) : (
        <div className="space-y-1 text-xs text-muted-foreground">
          {showCurrent && goal.currentValueMinor != null && (
            <p className="[overflow-wrap:anywhere]">
              {isDebt
                ? "Current total debt"
                : `Current ${metricLabel.toLowerCase()}`}
              :{" "}
              <span className="tabular-nums">
                {amount(goal.currentValueMinor)}
              </span>
            </p>
          )}
          {showCurrent && goal.remainingMinor != null && (
            <p className="[overflow-wrap:anywhere]">
              {isDebt
                ? "Amount still to repay to reach target"
                : "Remaining to target"}
              :{" "}
              <span className="font-medium tabular-nums text-foreground">
                {amount(Math.max(0, goal.remainingMinor))}
              </span>
            </p>
          )}
          {goal.currentValueMinor == null && (
            <p>Current {metricLabel.toLowerCase()} unavailable.</p>
          )}
          {progress == null && (
            <p>
              {isDebt && goal.startingValueMinor == null
                ? "Repayment progress starts when a starting debt balance is saved at the first eligible Overview observation."
                : "Progress unavailable."}
            </p>
          )}
          {goal.status === "upcoming" && (
            <p>
              Completion tracking starts in {goal.year}. Any progress shown uses
              today’s {metricLabel.toLowerCase()}.
            </p>
          )}
        </div>
      )}
    </li>
  );
}
