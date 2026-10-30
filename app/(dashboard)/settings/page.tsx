import { requireSession } from '@/lib/server/session';
import { getSettings } from "@/app/actions/settings"
import { listCashAccounts } from "@/app/actions/cash"
import type { CashAccount, SettingsView } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { SettingsForm } from "./SettingsForm"
import { CashAccountsManager } from "./CashAccountsManager"

export const dynamic = "force-dynamic"

const DEFAULT_SETTINGS: SettingsView = {
  baseCurrency: "EUR",
  defaultReturnPct: 7,
  defaultContributionMinor: 0,
  priceRefreshMinutes: 60,
  theme: "dark",
}

export default async function SettingsPage() {
  await requireSession();
  let settings = DEFAULT_SETTINGS
  try {
    settings = await getSettings()
  } catch {
    settings = DEFAULT_SETTINGS
  }

  let cash: CashAccount[] = []
  try {
    cash = await listCashAccounts()
  } catch {
    cash = []
  }

  const currency = settings.baseCurrency || "EUR"

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Cash accounts, currency, projection defaults, price refresh, and appearance."
      />

      <SectionCard
        title="Bank & cash accounts"
        description="Your combined balance across all accounts counts toward net worth."
      >
        <CashAccountsManager initial={cash} currency={currency} />
      </SectionCard>

      <SectionCard title="Preferences">
        <SettingsForm initial={settings} />
      </SectionCard>
    </div>
  )
}
