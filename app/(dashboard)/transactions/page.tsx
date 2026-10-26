import { ArrowLeftRight } from "lucide-react"

import { listCategories, listTransactions } from "@/app/actions/transactions"
import { getSettings } from "@/app/actions/settings"
import { listDebts } from "@/app/actions/debts"
import type { CategoryView, DebtView, PaginatedTransactions } from "@/lib/types"
import { PageHeader } from "@/components/shell"
import { SectionCard } from "@/components/ui/section-card"
import { EmptyState } from "@/components/states"
import { TransactionDialog } from "./TransactionDialog"
import { TransactionsTable } from "./TransactionsTable"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 25

const EMPTY: PaginatedTransactions = {
  rows: [],
  total: 0,
  totals: [],
  page: 1,
  pageSize: PAGE_SIZE,
}

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; search?: string }>
}) {
  const sp = await searchParams
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1)
  const search = (sp.search ?? "").trim()

  let data = EMPTY
  let categories: CategoryView[] = []
  let debts: DebtView[] = []
  let currency = "EUR"

  try {
    const settings = await getSettings()
    currency = settings.baseCurrency || "EUR"
  } catch {
    /* default EUR */
  }

  try {
    data = await listTransactions({
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
    })
  } catch {
    data = EMPTY
  }

  try {
    categories = await listCategories()
  } catch {
    categories = []
  }

  try {
    debts = await listDebts()
  } catch {
    debts = []
  }

  const isEmpty = data.total === 0 && !search

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Activity"
        title="Transactions"
        description="Browse, search, add, edit, and recategorize your transactions."
      />

      {isEmpty ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No transactions yet"
          description="Import a CSV of your transactions, or add one manually."
          action={<TransactionDialog categories={categories} debts={debts} currency={currency} />}
        />
      ) : (
        <SectionCard noBodyPadding contentClassName="p-4 sm:p-5">
          <TransactionsTable
            key={search}
            rows={data.rows}
            totals={data.totals}
            categories={categories}
            debts={debts}
            total={data.total}
            page={data.page}
            pageSize={data.pageSize}
            currency={currency}
            initialSearch={search}
          />
        </SectionCard>
      )}
    </div>
  )
}
