/**
 * Idempotent seed: default category tree, starter categorization rules, and a
 * default settings row. Safe to run multiple times (TASK_BOARD T2.3).
 *   pnpm db:seed
 */
import 'dotenv/config';

import { db } from './index';
import { categories, categorizationRules, settings } from './schema';

const DEFAULT_CATEGORIES = [
  { name: 'Income', color: '#34D399', icon: 'banknote', isIncome: true },
  { name: 'Groceries', color: '#A3B18A', icon: 'shopping-cart' },
  { name: 'Dining', color: '#E0B589', icon: 'utensils' },
  { name: 'Transport', color: '#7C9CBF', icon: 'car' },
  { name: 'Housing', color: '#C68A5E', icon: 'home' },
  { name: 'Utilities', color: '#8FB3A6', icon: 'plug' },
  { name: 'Shopping', color: '#C99CB4', icon: 'shopping-bag' },
  { name: 'Entertainment', color: '#B0A6C9', icon: 'clapperboard' },
  { name: 'Health', color: '#D49A8A', icon: 'heart-pulse' },
  { name: 'Travel', color: '#60A5FA', icon: 'plane' },
  { name: 'Taxes', color: '#BFA05A', icon: 'landmark' },
  { name: 'Debt', color: '#C68A5E', icon: 'landmark' },
  { name: 'Fees & Charges', color: '#F87171', icon: 'receipt' },
  { name: 'Transfers', color: '#A1A1AA', icon: 'arrow-left-right' },
  { name: 'Uncategorized', color: '#71717A', icon: 'circle-help' },
];

const DEFAULT_RULES: { pattern: string; category: string }[] = [
  { pattern: 'PAYROLL', category: 'Income' },
  { pattern: 'DIRECT DEP', category: 'Income' },
  { pattern: 'WHOLE FOODS', category: 'Groceries' },
  { pattern: 'TRADER JOE', category: 'Groceries' },
  { pattern: 'SAFEWAY', category: 'Groceries' },
  { pattern: 'UBER EATS', category: 'Dining' },
  { pattern: 'DOORDASH', category: 'Dining' },
  { pattern: 'STARBUCKS', category: 'Dining' },
  { pattern: 'UBER', category: 'Transport' },
  { pattern: 'LYFT', category: 'Transport' },
  { pattern: 'SHELL', category: 'Transport' },
  { pattern: 'NETFLIX', category: 'Entertainment' },
  { pattern: 'SPOTIFY', category: 'Entertainment' },
  { pattern: 'RENT', category: 'Housing' },
  { pattern: 'MORTGAGE', category: 'Housing' },
  { pattern: 'ELECTRIC', category: 'Utilities' },
  { pattern: 'COMCAST', category: 'Utilities' },
  { pattern: 'AMAZON', category: 'Shopping' },
  { pattern: 'TRANSFER', category: 'Transfers' },
];

async function main() {
  const existing = await db.select().from(categories);
  const catByName = new Map(existing.map((c) => [c.name, c]));

  // Insert any default categories that aren't present yet. Idempotent, and lets
  // newly-added defaults (e.g. "Taxes") land in an already-populated DB on re-seed.
  const missing = DEFAULT_CATEGORIES.filter((c) => !catByName.has(c.name));
  if (missing.length) {
    const inserted = await db.insert(categories).values(missing).returning();
    for (const c of inserted) catByName.set(c.name, c);
    console.log(`✓ Seeded ${inserted.length} categories (${inserted.map((c) => c.name).join(', ')})`);
  } else {
    console.log('• All default categories already present — skipping');
  }

  const existingRules = await db.select().from(categorizationRules);
  if (existingRules.length === 0) {
    const rows = DEFAULT_RULES.map((r, i) => ({
      pattern: r.pattern,
      matchType: 'contains' as const,
      categoryId: catByName.get(r.category)?.id,
      priority: 100 + i,
    })).filter((r): r is typeof r & { categoryId: string } => Boolean(r.categoryId));
    if (rows.length) await db.insert(categorizationRules).values(rows);
    console.log(`✓ Seeded ${rows.length} categorization rules`);
  } else {
    console.log('• Rules already present — skipping');
  }

  const existingSettings = await db.select().from(settings);
  if (existingSettings.length === 0) {
    await db.insert(settings).values({ baseCurrency: 'EUR' });
    console.log('✓ Seeded default settings row (base currency EUR)');
  } else {
    console.log('• Settings already present — skipping');
  }

  console.log('Seed complete.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
