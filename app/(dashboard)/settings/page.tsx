import { getSettings } from "@/app/actions/settings"
import type { SettingsView } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { SettingsForm } from "./SettingsForm"

export const dynamic = "force-dynamic"

const DEFAULT_SETTINGS: SettingsView = {
  baseCurrency: "EUR",
  defaultReturnPct: 7,
  defaultContributionMinor: 0,
  priceRefreshMinutes: 60,
  theme: "dark",
}

export default async function SettingsPage() {
  let settings = DEFAULT_SETTINGS
  try {
    settings = await getSettings()
  } catch {
    settings = DEFAULT_SETTINGS
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Currency, projection defaults, price refresh, and appearance."
      />

      <SectionCard title="Preferences">
        <SettingsForm initial={settings} />
      </SectionCard>
    </div>
  )
}
