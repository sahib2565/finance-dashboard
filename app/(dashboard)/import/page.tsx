import { requireSession } from '@/lib/server/session';
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { ImportTabs } from "./ImportTabs"

export const dynamic = "force-dynamic"

export default async function ImportPage() {
  await requireSession();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Data"
        title="Import"
        description="Upload a CSV, map its columns, preview, and import. Need a template? Grab a sample below."
      />

      <SectionCard
        title="Upload CSV"
        description="Transactions use date, description, amount (+ optional type, currency, account, category). Stocks use ticker, quantity, medium price (avg price/share)."
      >
        <ImportTabs />
      </SectionCard>

      <SectionCard title="Sample files" description="Download a template to see the expected format.">
        <ul className="flex flex-wrap gap-4 text-sm">
          <li>
            <a
              href="/samples/transactions.sample.csv"
              download
              className="text-primary underline-offset-4 hover:underline"
            >
              transactions.sample.csv
            </a>
          </li>
          <li>
            <a
              href="/samples/stocks.sample.csv"
              download
              className="text-primary underline-offset-4 hover:underline"
            >
              stocks.sample.csv
            </a>
          </li>
        </ul>
      </SectionCard>
    </div>
  )
}
