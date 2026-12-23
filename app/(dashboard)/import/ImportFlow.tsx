"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import Papa from "papaparse"
import { CheckCircle2, FileUp, Upload } from "lucide-react"
import { toast } from "sonner"

import type { ColumnMapping, ImportResult } from "@/lib/types"
import { type CanonicalField, suggestMapping } from "@/lib/schema/csv"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const NONE = "__none__"

export type ImportKind = "transactions" | "stocks"

export type ImportFlowProps = {
  kind: ImportKind
  fields: CanonicalField[]
  /** The matching server action (importTransactions / importStocks). */
  action: (
    rows: Record<string, string>[],
    mapping: ColumnMapping,
    fileName: string,
    isPersonal?: boolean
  ) => Promise<ImportResult>
  /** Show the personal/family toggle (transactions only). */
  supportsPersonal?: boolean
}

export function ImportFlow({ kind, fields, action, supportsPersonal = false }: ImportFlowProps) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  const [fileName, setFileName] = React.useState<string | null>(null)
  const [headers, setHeaders] = React.useState<string[]>([])
  const [rows, setRows] = React.useState<Record<string, string>[]>([])
  const [mapping, setMapping] = React.useState<ColumnMapping>({})
  const [result, setResult] = React.useState<ImportResult | null>(null)
  const [isPersonal, setIsPersonal] = React.useState(true)
  const inputRef = React.useRef<HTMLInputElement>(null)

  function reset() {
    setFileName(null)
    setHeaders([])
    setRows([])
    setMapping({})
    setResult(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setResult(null)
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const fileHeaders = res.meta.fields ?? []
        const data = (res.data ?? []).filter((r) =>
          Object.values(r).some((v) => v != null && String(v).trim() !== "")
        )
        setFileName(file.name)
        setHeaders(fileHeaders)
        setRows(data)
        setMapping(suggestMapping(fileHeaders, fields))
        if (data.length === 0) {
          toast.error("That file has no data rows.")
        }
      },
      error: () => toast.error("Couldn't parse that CSV file."),
    })
  }

  function setFieldMapping(fieldKey: string, header: string) {
    setMapping((m) => {
      const next = { ...m }
      if (header === NONE) delete next[fieldKey]
      else next[fieldKey] = header
      return next
    })
  }

  const missingRequired = fields
    .filter((f) => f.required && !mapping[f.key])
    .map((f) => f.label)

  function onSubmit() {
    if (rows.length === 0) {
      toast.error("Choose a CSV file first.")
      return
    }
    if (missingRequired.length > 0) {
      toast.error(`Map required fields: ${missingRequired.join(", ")}`)
      return
    }
    startTransition(async () => {
      try {
        const res = await action(rows, mapping, fileName ?? `${kind}.csv`, isPersonal)
        setResult(res)
        const ok = res.added + res.updated
        if (ok > 0) {
          toast.success(`Imported ${ok} ${ok === 1 ? "row" : "rows"}`)
          router.refresh()
        } else if (res.errors.length > 0) {
          toast.error("Import finished with errors")
        } else {
          toast.info("Nothing to import")
        }
      } catch {
        toast.error("Import failed. Please try again.")
      }
    })
  }

  const previewRows = rows.slice(0, 5)
  const headerOptions = [NONE, ...headers]

  return (
    <div className="space-y-6">
      {/* Step 1: file */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={onFile}
          className="hidden"
          id={`file-${kind}`}
        />
        <Button variant="outline" nativeButton={false} render={<label htmlFor={`file-${kind}`} />}>
          <FileUp />
          Choose CSV
        </Button>
        {fileName && (
          <span className="text-sm text-muted-foreground">
            {fileName} · {rows.length} {rows.length === 1 ? "row" : "rows"}
          </span>
        )}
        {fileName && (
          <Button variant="ghost" size="sm" onClick={reset}>
            Clear
          </Button>
        )}
      </div>

      {/* Personal/family toggle (transactions only) */}
      {supportsPersonal && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 px-4 py-3">
          <div className="space-y-0.5">
            <Label htmlFor={`personal-${kind}`} className="text-sm">
              These are my personal transactions
            </Label>
            <p className="text-xs text-muted-foreground">
              Turn off for a family member&apos;s file — family transactions are excluded from Overview and Spending.
            </p>
          </div>
          <Switch
            id={`personal-${kind}`}
            checked={isPersonal}
            onCheckedChange={(v) => setIsPersonal(Boolean(v))}
          />
        </div>
      )}

      {headers.length > 0 && (
        <>
          {/* Step 2: mapping */}
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Map columns</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <div key={field.key} className="grid gap-1.5">
                  <Label className="gap-1.5">
                    {field.label}
                    {field.required && (
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    )}
                  </Label>
                  <Select
                    value={mapping[field.key] ?? NONE}
                    onValueChange={(v) => setFieldMapping(field.key, String(v))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Not mapped" />
                    </SelectTrigger>
                    <SelectContent>
                      {headerOptions.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h === NONE ? "Not mapped" : h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            {missingRequired.length > 0 && (
              <p className="text-xs text-destructive">
                Required, not yet mapped: {missingRequired.join(", ")}
              </p>
            )}
          </div>

          {/* Step 3: preview */}
          {previewRows.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Preview (first {previewRows.length})
              </p>
              <div className="rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {fields
                        .filter((f) => mapping[f.key])
                        .map((f) => (
                          <TableHead key={f.key}>{f.label}</TableHead>
                        ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewRows.map((row, i) => (
                      <TableRow key={i}>
                        {fields
                          .filter((f) => mapping[f.key])
                          .map((f) => (
                            <TableCell key={f.key} className="text-muted-foreground">
                              {row[mapping[f.key]] ?? "—"}
                            </TableCell>
                          ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* Step 4: submit */}
          <Button onClick={onSubmit} disabled={isPending || missingRequired.length > 0}>
            <Upload />
            {isPending ? "Importing…" : `Import ${rows.length} rows`}
          </Button>
        </>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="size-4 text-positive" />
            <span className="text-sm font-medium text-foreground">Import complete</span>
            <Badge variant="outline">Added {result.added}</Badge>
            <Badge variant="outline">Updated {result.updated}</Badge>
            <Badge variant="outline">Skipped {result.skipped}</Badge>
          </div>
          {result.errors.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-destructive">
                {result.errors.length} {result.errors.length === 1 ? "error" : "errors"}
              </p>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                {result.errors.slice(0, 50).map((err, i) => (
                  <li key={i} className="tabular">
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
