import { RE2 } from 're2-wasm';

const cache = new Map<string, RE2 | null>();

/** Linear-time matching with bounded input, pattern size and compiled cache. */
export function compileRuleRegex(pattern: string): RE2 | null {
  if (pattern.length > 512) return null;
  if (cache.has(pattern)) return cache.get(pattern)!;
  let compiled: RE2 | null;
  try { compiled = new RE2(pattern, 'iu'); } catch { compiled = null; }
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(pattern, compiled);
  return compiled;
}

export function matchRuleRegex(pattern: string, value: string): boolean {
  if (value.length > 10_000) return false;
  return compileRuleRegex(pattern)?.test(value) ?? false;
}
