/**
 * Pure chart tokens + formatters — SERVER-SAFE (no "use client").
 *
 * Split out of chart-theme.tsx so server components (e.g. the Spending page) can
 * use chartColor / compactCurrency without crossing the client boundary. The
 * client wrappers (ChartFrame, ThemedTooltip) live in chart-theme.tsx, which
 * re-exports everything here for existing client imports.
 *
 * This is the ONLY place in components/** allowed to name raw hex — recharts needs
 * concrete color strings for SVG fill/stroke.
 */

/** Categorical palette — mirrors --chart-1..8 in app/globals.css (dark theme). */
export const CHART_COLORS = [
  "#C68A5E",
  "#7C9CBF",
  "#A3B18A",
  "#C99CB4",
  "#E0B589",
  "#8FB3A6",
  "#B0A6C9",
  "#D49A8A",
] as const

/** Semantic series colors — always use these for financial up/down. */
export const CHART_SEMANTIC = {
  positive: "var(--positive)",
  negative: "var(--negative)",
  warning: "var(--warning)",
  info: "var(--info)",
  accent: "var(--primary)",
} as const

/** Theme tokens consumed by axes/grid/tooltip, read from CSS vars. */
export const CHART_THEME = {
  grid: "var(--border)",
  axis: "var(--text-muted)",
  axisLine: "var(--border)",
  tooltipBg: "var(--popover)",
  tooltipBorder: "var(--border)",
  tooltipText: "var(--popover-foreground)",
} as const

/** Pick a categorical color by index (wraps around the palette). */
export function chartColor(index: number): string {
  return CHART_COLORS[((index % CHART_COLORS.length) + CHART_COLORS.length) % CHART_COLORS.length]
}

/**
 * Compact currency tick formatter for axes, e.g. 12345 -> "$12k", 1_250_000 ->
 * "$1.3M", -980 -> "-$980". Pure; defaults to USD with no decimals.
 */
export function compactCurrency(value: number, currency = "USD"): string {
  if (!Number.isFinite(value)) return ""
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value)
  } catch {
    const sign = value < 0 ? "-" : ""
    const abs = Math.abs(value)
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`
    if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`
    return `${sign}$${Math.round(abs)}`
  }
}

/** Shared axis props — spread onto <XAxis>/<YAxis> for consistent styling. */
export const axisDefaults = {
  stroke: CHART_THEME.axis,
  tick: { fill: CHART_THEME.axis, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: CHART_THEME.axisLine },
  className: "tabular",
} as const

/** Shared grid props — spread onto <CartesianGrid>. */
export const gridDefaults = {
  stroke: CHART_THEME.grid,
  strokeDasharray: "3 3",
  vertical: false,
} as const
