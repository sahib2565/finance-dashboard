/**
 * Map a CSV "exchange" label to a provider symbol (Yahoo Finance convention).
 *
 * Yahoo uses a suffix per exchange — e.g. SAP.DE (XETRA), ENI.MI (Borsa Italiana / Milano),
 * VOD.L (LSE); US listings have no suffix. The local ticker from the CSV is combined with
 * the suffix to form the symbol the market provider queries.
 */
export const EXCHANGE_SUFFIX: Record<string, string> = {
  // Germany — XETRA / Frankfurt
  XETR: ".DE", XETRA: ".DE", ETR: ".DE", DE: ".DE", GER: ".DE", GY: ".DE", XGER: ".DE",
  FRA: ".F", FRANKFURT: ".F",
  // Italy — Borsa Italiana (Milano)
  "MILANO BORSA": ".MI", "BORSA ITALIANA": ".MI", MILANO: ".MI", MILAN: ".MI", MIL: ".MI",
  MTA: ".MI", BIT: ".MI", XMIL: ".MI", IM: ".MI", MI: ".MI",
  // UK — LSE
  LSE: ".L", LON: ".L", LONDON: ".L", XLON: ".L", LN: ".L",
  // Euronext
  PARIS: ".PA", EPA: ".PA", XPAR: ".PA", FP: ".PA",
  AMSTERDAM: ".AS", AMS: ".AS", XAMS: ".AS", NA: ".AS",
  BRUSSELS: ".BR", XBRU: ".BR",
  LISBON: ".LS", XLIS: ".LS",
  // Switzerland — SIX
  SIX: ".SW", SWISS: ".SW", XSWX: ".SW", EBS: ".SW", SW: ".SW",
  // Spain — BME Madrid
  MADRID: ".MC", BME: ".MC", XMAD: ".MC", MC: ".MC",
  // Austria — Vienna
  VIENNA: ".VI", XWBO: ".VI",
  // Nordics
  STOCKHOLM: ".ST", XSTO: ".ST",
  HELSINKI: ".HE", XHEL: ".HE",
  COPENHAGEN: ".CO", XCSE: ".CO",
  OSLO: ".OL", XOSL: ".OL",
  // North America — no suffix
  US: "", USA: "", NASDAQ: "", NYSE: "", NYQ: "", NMS: "", NGM: "", XNAS: "", XNYS: "",
  ARCA: "", AMEX: "", BATS: "",
  // Canada
  TSX: ".TO", TORONTO: ".TO", XTSE: ".TO",
}

/** Normalize a raw exchange label: trim, collapse whitespace, uppercase. */
export function normalizeExchange(raw?: string | null): string {
  return (raw ?? "").replace(/\s+/g, " ").trim().toUpperCase()
}

/**
 * Build the provider symbol from a local ticker + exchange label.
 * - A ticker that already contains a "." is treated as fully qualified and returned as-is.
 * - Known exchanges append the Yahoo suffix; blank/unknown exchanges return the bare ticker.
 */
export function resolveSymbol(ticker: string, exchange?: string | null): string {
  const t = ticker.replace(/\s+/g, "").toUpperCase()
  if (!t || t.includes(".")) return t
  const ex = normalizeExchange(exchange)
  if (!ex) return t
  const suffix = EXCHANGE_SUFFIX[ex]
  return suffix !== undefined ? `${t}${suffix}` : t
}

/** True when the exchange label is recognized (blank counts as known = US/unspecified). */
export function isKnownExchange(exchange?: string | null): boolean {
  const ex = normalizeExchange(exchange)
  return ex === "" || ex in EXCHANGE_SUFFIX
}
