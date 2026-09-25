"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteObjective, upsertObjective } from "@/app/actions/objectives";
import type { ObjectiveInput, ObjectiveView } from "@/lib/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ObjectiveDialogProps = {
  objective?: ObjectiveView;
  baseCurrency: string;
  currentYear: number;
  defaultScope?: ObjectiveInput["scope"];
};

export function ObjectiveDialog(props: ObjectiveDialogProps) {
  const [open, setOpen] = React.useState(false);
  const busyRef = React.useRef(false);
  const { objective, defaultScope } = props;
  const addLabel =
    defaultScope === "yearly"
      ? "Add yearly goal"
      : defaultScope === "lifetime"
        ? "Add lifetime goal"
        : "Add goal";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busyRef.current) setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <button
            type="button"
            aria-label={objective ? `Manage goal: ${objective.name}` : addLabel}
            className={buttonVariants({
              variant: objective ? "ghost" : "outline",
              size: "sm",
              className: "min-h-10",
            })}
          >
            {objective ? (
              <Pencil aria-hidden="true" />
            ) : (
              <Plus aria-hidden="true" />
            )}
            {objective ? "Manage" : addLabel}
          </button>
        }
      />
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        {open && (
          <ObjectiveForm
            {...props}
            busyRef={busyRef}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ObjectiveForm({
  objective,
  baseCurrency,
  currentYear,
  defaultScope = "yearly",
  busyRef,
  onDone,
}: ObjectiveDialogProps & {
  busyRef: React.RefObject<boolean>;
  onDone: () => void;
}) {
  const router = useRouter();
  const prefix = React.useId();
  const [isPending, startTransition] = React.useTransition();
  const [operation, setOperation] = React.useState<"save" | "delete">("save");
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [name, setName] = React.useState(objective?.name ?? "");
  const [scope, setScope] = React.useState<ObjectiveInput["scope"]>(
    objective?.scope ?? defaultScope,
  );
  const [year, setYear] = React.useState(
    String(objective?.year ?? currentYear),
  );
  const [target, setTarget] = React.useState(
    objective ? (objective.targetMinor / 100).toFixed(2) : "",
  );
  const currency = objective?.currency ?? baseCurrency;
  const completed =
    objective?.status === "completed" || objective?.completedAt != null;

  function mutate(kind: "save" | "delete", input?: ObjectiveInput) {
    if (busyRef.current) return;
    busyRef.current = true;
    setOperation(kind);
    setError(null);
    startTransition(async () => {
      try {
        if (kind === "delete" && objective) {
          await deleteObjective(objective.id);
        } else if (input) {
          const result = await upsertObjective(input);
          if ("error" in result) {
            setError(result.error);
            return;
          }
        } else {
          return;
        }
        toast.success(
          kind === "delete"
            ? "Goal deleted"
            : objective
              ? "Goal updated"
              : "Goal added",
        );
        onDone();
        router.refresh();
      } catch {
        setError(
          kind === "delete"
            ? "Couldn't delete this goal. Please try again."
            : "Couldn't save this goal. Please check your entries and try again.",
        );
      } finally {
        busyRef.current = false;
      }
    });
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || confirmDelete) return;
    // Parse cents exactly, rejecting extra decimal places instead of rounding.
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(target.trim());
    const targetMinor =
      completed && objective
        ? objective.targetMinor
        : match
          ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
          : NaN;
    const selectedScope = completed && objective ? objective.scope : scope;
    const selectedYear =
      completed && objective
        ? objective.year
        : selectedScope === "yearly"
          ? Number(year)
          : null;
    let message: string | null = null;
    if (!name.trim() || name.trim().length > 120)
      message = "Enter a name of 1–120 characters.";
    else if (
      !Number.isSafeInteger(targetMinor) ||
      targetMinor <= 0 ||
      targetMinor > 100000000000000
    )
      message =
        "Enter a positive target up to 1,000,000,000,000 with at most two decimal places.";
    else if (
      selectedScope === "yearly" &&
      (selectedYear == null ||
        !Number.isInteger(selectedYear) ||
        selectedYear < 2000 ||
        selectedYear > 9999)
    )
      message = "Choose a calendar year from 2000 to 9999.";
    if (message) {
      setError(message);
      return;
    }
    mutate("save", {
      id: objective?.id,
      name: name.trim(),
      scope: selectedScope,
      year: selectedYear,
      targetMinor,
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {objective ? "Manage goal" : "Add net-worth goal"}
        </DialogTitle>
        <DialogDescription>
          Yearly goals are absolute net-worth targets for a selected calendar
          year, not amounts to save that year. Lifetime goals have no deadline.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} className="grid gap-4" aria-busy={isPending}>
        <fieldset
          disabled={isPending || confirmDelete}
          className="grid min-w-0 gap-4 disabled:opacity-60"
        >
          <div className="grid gap-2">
            <Label htmlFor={`${prefix}-name`}>Goal name</Label>
            <Input
              id={`${prefix}-name`}
              name="name"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. First €100,000"
              autoFocus
            />
          </div>
          {completed && (
            <p
              id={`${prefix}-locked`}
              className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground"
            >
              This goal is completed. You can rename it, but its target, scope
              and year are locked. Create another goal to set a different
              target.
            </p>
          )}
          <fieldset
            disabled={completed}
            aria-describedby={completed ? `${prefix}-locked` : undefined}
            className="grid min-w-0 gap-4 disabled:opacity-60"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor={`${prefix}-scope`}>Scope</Label>
                <Select
                  value={scope}
                  disabled={completed || isPending || confirmDelete}
                  onValueChange={(value) => {
                    if (value === "yearly" || value === "lifetime")
                      setScope(value);
                  }}
                >
                  <SelectTrigger id={`${prefix}-scope`} className="w-full">
                    <SelectValue>
                      {scope === "yearly" ? "Yearly" : "Lifetime"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yearly">Yearly</SelectItem>
                    <SelectItem value="lifetime">Lifetime</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {scope === "yearly" && (
                <div className="grid gap-2">
                  <Label htmlFor={`${prefix}-year`}>Calendar year</Label>
                  <Input
                    id={`${prefix}-year`}
                    name="year"
                    type="number"
                    inputMode="numeric"
                    required
                    min="2000"
                    max="9999"
                    step="1"
                    value={year}
                    onChange={(event) => setYear(event.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${prefix}-target`}>
                Net-worth target ({currency === "EUR" ? "€" : currency})
              </Label>
              <Input
                id={`${prefix}-target`}
                name="target"
                type="number"
                inputMode="decimal"
                required
                min="0.01"
                max="1000000000000"
                step="0.01"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="100000.00"
                aria-describedby={`${prefix}-currency`}
              />
            </div>
          </fieldset>
          <p
            id={`${prefix}-currency`}
            className="text-xs text-muted-foreground"
          >
            {objective
              ? `This goal keeps its original currency (${currency === "EUR" ? "€ · EUR" : currency}).`
              : `New goals are stored in your base currency (${currency === "EUR" ? "€ · EUR" : currency}).`}
          </p>
          <p className="text-xs text-muted-foreground">
            Completion is recorded when Overview is checked with an available
            valuation at or above the target; yearly goals must be checked
            during their selected year. Completion is never inferred
            retroactively.
          </p>
          {scope === "yearly" && Number(year) < currentYear && !completed && (
            <p className="text-xs text-muted-foreground">
              This year has ended. The goal will be expired, with no historical
              progress or completion inferred from today’s balance.
            </p>
          )}
        </fieldset>
        {confirmDelete && (
          <div
            role="group"
            aria-labelledby={`${prefix}-delete`}
            className="space-y-3 rounded-lg border border-destructive/40 p-3"
          >
            <p
              id={`${prefix}-delete`}
              className="text-sm [overflow-wrap:anywhere]"
            >
              Delete “{objective?.name}”? This permanently removes the goal
              {completed ? " and its completion record" : ""}. Your balances are
              unchanged.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                className="min-h-10"
                onClick={() => {
                  setConfirmDelete(false);
                  setError(null);
                }}
              >
                Keep goal
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isPending}
                className="min-h-10"
                onClick={() => {
                  if (objective && confirmDelete) mutate("delete");
                }}
              >
                {isPending && operation === "delete"
                  ? "Deleting…"
                  : "Confirm delete"}
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="text-sm text-destructive [overflow-wrap:anywhere]"
          >
            {error}
          </p>
        )}
        <DialogFooter>
          {objective && !confirmDelete && (
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              className="min-h-10 sm:mr-auto"
              onClick={() => {
                setError(null);
                setConfirmDelete(true);
              }}
            >
              <Trash2 aria-hidden="true" /> Delete
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            className="min-h-10"
            onClick={onDone}
          >
            Cancel
          </Button>
          {!confirmDelete && (
            <Button type="submit" disabled={isPending} className="min-h-10">
              {isPending ? "Saving…" : objective ? "Save changes" : "Add goal"}
            </Button>
          )}
        </DialogFooter>
      </form>
    </>
  );
}
