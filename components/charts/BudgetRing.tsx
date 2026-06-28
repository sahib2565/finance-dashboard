/**
 * "Safe to spend" ring: completion = personal spend / affordable budget,
 * with the remaining amount in the center. Presentational (server-safe) — takes
 * integer minor units + currency and formats internally.
 */

function fmt(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100)
  } catch {
    return (minor / 100).toFixed(2)
  }
}

export function BudgetRing({
  spentMinor,
  affordableMinor,
  remainingMinor,
  currency,
}: {
  spentMinor: number
  affordableMinor: number
  remainingMinor: number
  currency: string
}) {
  const size = 200
  const stroke = 16
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r

  const ratio = affordableMinor > 0 ? spentMinor / affordableMinor : 0
  const pct = Math.max(0, Math.min(1, ratio))
  const over = remainingMinor < 0
  const ringColor = over ? "var(--negative)" : "var(--positive)"
  const dash = pct * c
  const pctLabel = affordableMinor > 0 ? Math.round(ratio * 100) : 0

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={ringColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c - dash}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {over ? "Over budget" : "Left to spend"}
          </span>
          <span
            className="font-heading text-3xl font-bold tabular"
            style={over ? { color: "var(--negative)" } : undefined}
          >
            {fmt(remainingMinor, currency)}
          </span>
          <span className="text-xs text-muted-foreground tabular">{pctLabel}% used</span>
        </div>
      </div>
      <div className="flex w-full items-center justify-between text-xs text-muted-foreground">
        <span className="tabular">{fmt(spentMinor, currency)} spent</span>
        <span className="tabular">{fmt(affordableMinor, currency)} budget</span>
      </div>
    </div>
  )
}
