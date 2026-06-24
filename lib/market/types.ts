/**
 * Market-data provider contract (TASK_BOARD T3.4 · MASTER_PLAN A6).
 * Implementations are swappable behind this interface; the active one is chosen by
 * env.MARKET_DATA_PROVIDER. Prices are returned in INTEGER MINOR UNITS.
 */
export interface Quote {
  ticker: string;
  /** Latest price in minor units (e.g. cents). */
  priceMinor: number;
  /** ISO-4217 currency of the quote. */
  currency: string;
  /** ISO timestamp the quote is "as of". */
  asOf: string;
}

export interface MarketDataProvider {
  readonly name: string;
  /**
   * Fetch quotes for the given tickers. On a per-ticker failure the provider SKIPS
   * that ticker rather than failing the whole batch — the returned array may be shorter
   * than `tickers`.
   */
  getQuotes(tickers: string[]): Promise<Quote[]>;
}
