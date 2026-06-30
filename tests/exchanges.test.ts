import { describe, expect, it } from 'vitest';

import { isKnownExchange, normalizeExchange, resolveSymbol } from '@/lib/market/exchanges';

describe('market: resolveSymbol', () => {
  it('maps XETRA labels to the Yahoo .DE suffix', () => {
    expect(resolveSymbol('SAP', 'XETR')).toBe('SAP.DE');
    expect(resolveSymbol('ALV', 'XETRA')).toBe('ALV.DE');
  });

  it('maps Borsa Italiana / Milano labels to .MI', () => {
    expect(resolveSymbol('ENI', 'MILANO BORSA')).toBe('ENI.MI');
    expect(resolveSymbol('ISP', 'Borsa Italiana')).toBe('ISP.MI');
    expect(resolveSymbol('ENEL', 'milano')).toBe('ENEL.MI');
  });

  it('leaves US / blank exchanges as the bare ticker', () => {
    expect(resolveSymbol('AAPL', 'US')).toBe('AAPL');
    expect(resolveSymbol('AAPL', 'NASDAQ')).toBe('AAPL');
    expect(resolveSymbol('AAPL', '')).toBe('AAPL');
    expect(resolveSymbol('AAPL', undefined)).toBe('AAPL');
  });

  it('passes through a ticker that is already exchange-qualified', () => {
    expect(resolveSymbol('SAP.DE', 'XETR')).toBe('SAP.DE');
  });

  it('falls back to the bare ticker for an unknown exchange', () => {
    expect(resolveSymbol('FOO', 'NOWHERE')).toBe('FOO');
  });

  it('is case/whitespace-insensitive on the exchange label', () => {
    expect(resolveSymbol('eni', '  milano   borsa ')).toBe('ENI.MI');
  });
});

describe('market: normalizeExchange / isKnownExchange', () => {
  it('normalizes whitespace + case', () => {
    expect(normalizeExchange('  milano  borsa ')).toBe('MILANO BORSA');
  });
  it('recognizes known + blank labels, rejects unknown', () => {
    expect(isKnownExchange('XETR')).toBe(true);
    expect(isKnownExchange('MILANO BORSA')).toBe(true);
    expect(isKnownExchange('')).toBe(true);
    expect(isKnownExchange('NOWHERE')).toBe(false);
  });
});
