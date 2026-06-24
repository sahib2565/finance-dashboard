"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { Save } from "lucide-react"
import { toast } from "sonner"

import { updateSettings } from "@/app/actions/settings"
import type { SettingsView } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "JPY", "CAD", "AUD"]
const THEMES = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
]

export function SettingsForm({ initial }: { initial: SettingsView }) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const [isPending, startTransition] = React.useTransition()

  const [baseCurrency, setBaseCurrency] = React.useState(initial.baseCurrency)
  const [defaultReturnPct, setDefaultReturnPct] = React.useState(
    String(initial.defaultReturnPct)
  )
  const [contributionMajor, setContributionMajor] = React.useState(
    String(initial.defaultContributionMinor / 100)
  )
  const [priceRefreshMinutes, setPriceRefreshMinutes] = React.useState(
    String(initial.priceRefreshMinutes)
  )
  const [theme, setThemeValue] = React.useState(initial.theme || "dark")

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      try {
        await updateSettings({
          baseCurrency,
          defaultReturnPct: Number.parseFloat(defaultReturnPct) || 0,
          defaultContributionMinor: Math.round(
            (Number.parseFloat(contributionMajor) || 0) * 100
          ),
          priceRefreshMinutes: Math.max(
            1,
            Number.parseInt(priceRefreshMinutes, 10) || 60
          ),
          theme,
        })
        setTheme(theme)
        toast.success("Settings saved")
        router.refresh()
      } catch {
        toast.error("Couldn't save settings. Please try again.")
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>Base currency</Label>
          <Select value={baseCurrency} onValueChange={(v) => setBaseCurrency(String(v))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Used to format all amounts across the dashboard.
          </p>
        </div>

        <div className="grid gap-2">
          <Label>Theme</Label>
          <Select value={theme} onValueChange={(v) => setThemeValue(String(v))}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEMES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="set-return">Default return %</Label>
          <Input
            id="set-return"
            type="number"
            step="0.1"
            min="0"
            inputMode="decimal"
            value={defaultReturnPct}
            onChange={(e) => setDefaultReturnPct(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Seeds the Projections annual-return assumption.
          </p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="set-contribution">
            Default monthly contribution ({baseCurrency})
          </Label>
          <Input
            id="set-contribution"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            value={contributionMajor}
            onChange={(e) => setContributionMajor(e.target.value)}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="set-refresh">Price refresh interval (minutes)</Label>
          <Input
            id="set-refresh"
            type="number"
            min="1"
            inputMode="numeric"
            value={priceRefreshMinutes}
            onChange={(e) => setPriceRefreshMinutes(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            How often the background worker refreshes stock prices.
          </p>
        </div>
      </div>

      <Button type="submit" disabled={isPending}>
        <Save />
        {isPending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  )
}
