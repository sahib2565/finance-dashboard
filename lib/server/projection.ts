/**
 * Projection engine (TASK_BOARD T3.7).
 *
 * Deterministic monthly-compounding growth, plus an optional Monte Carlo fan
 * (p10/p50/p90) using a normal monthly-return model.
 *
 * Money is INTEGER MINOR UNITS. Math is done in plain floats internally (these are
 * forward-looking estimates, not ledger entries) and rounded to integer minor units
 * only when a value is recorded — never store a fractional minor unit.
 *
 * Deterministic model (per month over horizonYears*12 months):
 *   rMonth = (annualReturnPct / 100) / 12
 *   value  = value * (1 + rMonth) + monthlyContribution
 * A ProjectionPoint is recorded once per completed year (year 0 = starting value).
 */
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/lib/db';
import { projectionScenarios } from '@/lib/db/schema';
import type {
  ProjectionInput,
  ProjectionPoint,
  ProjectionResult,
  ProjectionScenarioView,
} from '@/lib/types';

const MONTE_CARLO_PATHS = 500;

const ProjectionSchema = z.object({
  currentValueMinor: z.number().finite().min(-100_000_000_000_000).max(100_000_000_000_000),
  annualReturnPct: z.number().finite().min(-100).max(100),
  monthlyContributionMinor: z.number().finite().min(-100_000_000_000_000).max(100_000_000_000_000),
  horizonYears: z.number().int().min(0).max(100),
  volatilityPct: z.number().finite().min(0).max(100).optional(),
  monteCarlo: z.boolean().optional(),
});

/** Deterministic compound-growth projection. Pure + testable. */
export function computeProjection(input: ProjectionInput): ProjectionResult {
  input = ProjectionSchema.parse(input);
  const horizonYears = Math.max(0, Math.floor(input.horizonYears));
  const rMonth = input.annualReturnPct / 100 / 12;
  const contribution = input.monthlyContributionMinor;

  const points: ProjectionPoint[] = [];

  let value = input.currentValueMinor;
  let contributed = input.currentValueMinor;

  // Year 0 — the starting position.
  points.push({
    year: 0,
    valueMinor: Math.round(value),
    contributedMinor: Math.round(contributed),
  });

  for (let year = 1; year <= horizonYears; year++) {
    for (let m = 0; m < 12; m++) {
      value = value * (1 + rMonth) + contribution;
      contributed += contribution;
    }
    points.push({
      year,
      valueMinor: Math.round(value),
      contributedMinor: Math.round(contributed),
    });
  }

  // If Monte Carlo is requested, attach percentile bands per year.
  if (input.monteCarlo) {
    const bands = computeMonteCarloBands(input);
    for (const p of points) {
      const band = bands.get(p.year);
      if (band) {
        p.p10 = band.p10;
        p.p50 = band.p50;
        p.p90 = band.p90;
      }
    }
  }

  const final = points[points.length - 1]!;
  const finalValueMinor = final.valueMinor;
  const totalContributedMinor = final.contributedMinor;
  return {
    points,
    finalValueMinor,
    totalContributedMinor,
    totalGrowthMinor: finalValueMinor - totalContributedMinor,
  };
}

interface Band {
  p10: number;
  p50: number;
  p90: number;
}

/**
 * Monte Carlo simulation: simulate `MONTE_CARLO_PATHS` paths of monthly returns drawn
 * from a normal distribution with mean = monthly expected return and stdev derived from
 * the annual volatility (vol_month = vol_annual / sqrt(12)). Returns per-year p10/p50/p90.
 *
 * Uses a seeded PRNG so percentiles are stable across runs (acceptance: "stable across seeds").
 */
export function computeMonteCarloBands(
  input: ProjectionInput,
  paths = MONTE_CARLO_PATHS,
  seed = 1337,
): Map<number, Band> {
  input = ProjectionSchema.parse(input);
  if (!Number.isInteger(paths) || paths < 1 || paths > MONTE_CARLO_PATHS) {
    throw new Error('Simulation paths must be between 1 and 500');
  }
  const horizonYears = Math.max(0, Math.floor(input.horizonYears));
  const months = horizonYears * 12;
  const meanMonth = input.annualReturnPct / 100 / 12;
  const volAnnual = (input.volatilityPct ?? 0) / 100;
  const volMonth = volAnnual / Math.sqrt(12);
  const contribution = input.monthlyContributionMinor;

  const rng = mulberry32(seed);

  // valuesByYear[year] = array of simulated end-of-year values across all paths.
  const valuesByYear: number[][] = Array.from({ length: horizonYears + 1 }, () => []);

  for (let p = 0; p < paths; p++) {
    let value = input.currentValueMinor;
    valuesByYear[0]!.push(value);
    for (let year = 1; year <= horizonYears; year++) {
      for (let m = 0; m < 12; m++) {
        const r = volMonth === 0 ? meanMonth : meanMonth + volMonth * gaussian(rng);
        value = value * (1 + r) + contribution;
      }
      valuesByYear[year]!.push(value);
    }
    void months;
  }

  const bands = new Map<number, Band>();
  for (let year = 0; year <= horizonYears; year++) {
    const sorted = valuesByYear[year]!.slice().sort((a, b) => a - b);
    bands.set(year, {
      p10: Math.round(percentile(sorted, 0.1)),
      p50: Math.round(percentile(sorted, 0.5)),
      p90: Math.round(percentile(sorted, 0.9)),
    });
  }
  return bands;
}

/** Linear-interpolated percentile of a pre-sorted array. */
export function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  const frac = idx - lo;
  return sorted[lo]! * (1 - frac) + sorted[hi]! * frac;
}

/** Deterministic PRNG (mulberry32) — small, fast, good enough for Monte Carlo bands. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard-normal sample via Box–Muller using a uniform PRNG. */
function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ---------------------------------------------------------------------------
// Action entry points + scenario persistence
// ---------------------------------------------------------------------------

export function getProjection(input: ProjectionInput): ProjectionResult {
  return computeProjection(input);
}

export async function listScenarios(): Promise<ProjectionScenarioView[]> {
  const rows = await db
    .select()
    .from(projectionScenarios)
    .where(sql`(${projectionScenarios.extra}->>'kind') IS DISTINCT FROM 'freedom-date-v1'`)
    .orderBy(projectionScenarios.createdAt);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    currentValueMinor: readExtraCurrentValue(r.extra),
    annualReturnPct: Number(r.annualReturnPct),
    monthlyContributionMinor: r.monthlyContributionMinor,
    horizonYears: r.horizonYears,
    volatilityPct: r.volatilityPct != null ? Number(r.volatilityPct) : undefined,
    monteCarlo: readExtraMonteCarlo(r.extra),
  }));
}

export async function saveScenario(
  input: ProjectionInput & { name: string },
): Promise<{ id: string }> {
  input = ProjectionSchema.extend({ name: z.string().trim().min(1).max(100) }).parse(input);
  // currentValueMinor / monteCarlo aren't first-class columns → stash in `extra`.
  const extra = {
    currentValueMinor: input.currentValueMinor,
    monteCarlo: input.monteCarlo ?? false,
  };
  const inserted = await db
    .insert(projectionScenarios)
    .values({
      name: input.name,
      annualReturnPct: String(input.annualReturnPct),
      monthlyContributionMinor: input.monthlyContributionMinor,
      horizonYears: input.horizonYears,
      volatilityPct: input.volatilityPct != null ? String(input.volatilityPct) : null,
      extra,
    })
    .returning({ id: projectionScenarios.id });
  return { id: inserted[0]!.id };
}

export async function deleteScenario(id: string): Promise<void> {
  await db.delete(projectionScenarios).where(and(eq(projectionScenarios.id, id)));
}

function readExtraCurrentValue(extra: unknown): number {
  if (extra && typeof extra === 'object' && 'currentValueMinor' in extra) {
    const v = (extra as Record<string, unknown>).currentValueMinor;
    if (typeof v === 'number') return v;
  }
  return 0;
}

function readExtraMonteCarlo(extra: unknown): boolean {
  if (extra && typeof extra === 'object' && 'monteCarlo' in extra) {
    return Boolean((extra as Record<string, unknown>).monteCarlo);
  }
  return false;
}
