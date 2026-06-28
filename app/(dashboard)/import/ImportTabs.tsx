"use client"

import * as React from "react"

import { importStocks, importTransactions } from "@/app/actions/import"
import { STOCK_FIELDS, TRANSACTION_FIELDS } from "@/lib/schema/csv"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ImportFlow } from "./ImportFlow"

/** Client tab container so each ImportFlow keeps its own parsed-file state. */
export function ImportTabs() {
  return (
    <Tabs defaultValue="transactions" className="w-full">
      <TabsList>
        <TabsTrigger value="transactions">Transactions</TabsTrigger>
        <TabsTrigger value="stocks">Stocks</TabsTrigger>
      </TabsList>

      <TabsContent value="transactions" className="pt-6">
        <ImportFlow
          kind="transactions"
          fields={TRANSACTION_FIELDS}
          action={importTransactions}
          supportsPersonal
        />
      </TabsContent>

      <TabsContent value="stocks" className="pt-6">
        <ImportFlow kind="stocks" fields={STOCK_FIELDS} action={importStocks} />
      </TabsContent>
    </Tabs>
  )
}
