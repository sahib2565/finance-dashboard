/**
 * Money helpers. All amounts are stored and computed as INTEGER MINOR UNITS
 * (e.g. cents). Never use floats for money math — use these helpers + decimal.js.
 */
import Decimal from 'decimal.js';

/** Convert a major-unit amount (e.g. "54.20" dollars) to minor units (5420 cents). */
export function toMinor(amount: number | string, fractionDigits = 2): number {
  return new Decimal(amount).times(Decimal.pow(10, fractionDigits)).round().toNumber();
}

/** Convert minor units (5420) back to a major-unit number (54.2). */
export function fromMinor(minor: number, fractionDigits = 2): number {
  return new Decimal(minor).div(Decimal.pow(10, fractionDigits)).toNumber();
}

/** Format minor units as a localized currency string, e.g. "$54.20". */
export function formatCurrency(minor: number, currency = 'USD', locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(fromMinor(minor));
}

/** Compact currency for axes/KPIs, e.g. "$12.3K". */
export function formatCompact(minor: number, currency = 'USD', locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(fromMinor(minor));
}

/** Format a fraction (0.1234) as a percent string ("12.34%"). */
export function formatPercent(fraction: number, fractionDigits = 2, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(fraction);
}
