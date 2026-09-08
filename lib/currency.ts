import Decimal from 'decimal.js';

/** The existing ledger stores hundredths for all currencies, including JPY. */
export function normalizeQuote(price: number | string, code: string) {
  const raw = code.trim();
  const pence = raw === 'GBp' || raw.toUpperCase() === 'GBX';
  const currency = pence ? 'GBP' : raw.toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Invalid quote currency');
  const value = new Decimal(price);
  if (!value.isFinite() || value.lte(0)) throw new Error('Invalid quote price');
  return { currency, priceMinor: value.times(pence ? 1 : 100).round().toNumber() };
}

/** rates[currency] is the number of native units per one base-currency unit. */
export function convertMinor(amount: Decimal.Value, from: string, base: string, rates: Record<string, number>): number {
  const pence = from === 'GBp' || from === 'GBX';
  const currency = pence ? 'GBP' : from.toUpperCase();
  const rate = currency === base ? 1 : rates[currency];
  if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Exchange rate unavailable: ${currency}/${base}`);
  return new Decimal(amount).div(pence ? 100 : 1).div(rate).round().toNumber();
}
