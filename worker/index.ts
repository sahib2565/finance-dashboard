/**
 * Price-refresh worker (TASK_BOARD T3.4).
 *
 * Standalone long-running process:
 *  1. On start, run refreshPrices() once immediately.
 *  2. Then schedule it via node-cron every env.PRICE_REFRESH_MINUTES minutes.
 *
 * Run with: pnpm worker  (tsx worker/index.ts)
 */
import 'dotenv/config';

import cron from 'node-cron';

import { env } from '@/lib/env';
import { refreshPrices } from '@/lib/market';

function log(message: string): void {
  console.log(`[worker ${new Date().toISOString()}] ${message}`);
}

async function runRefresh(): Promise<void> {
  try {
    const { updated, asOf } = await refreshPrices();
    log(`refreshPrices: updated ${updated} snapshot(s)${asOf ? `, as of ${asOf}` : ''}`);
  } catch (err) {
    log(`refreshPrices failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main(): Promise<void> {
  const minutes = env.PRICE_REFRESH_MINUTES;
  log(`starting (provider=${env.MARKET_DATA_PROVIDER}, interval=${minutes}m)`);

  // Initial refresh on boot.
  await runRefresh();

  // node-cron: run every N minutes. For N >= 60 fall back to top-of-hour.
  const expression = minutes >= 60 ? '0 * * * *' : `*/${Math.max(1, minutes)} * * * *`;
  if (!cron.validate(expression)) {
    log(`invalid cron expression "${expression}" — defaulting to every 15 minutes`);
    cron.schedule('*/15 * * * *', runRefresh);
  } else {
    cron.schedule(expression, runRefresh);
    log(`scheduled with cron "${expression}"`);
  }
}

main().catch((err) => {
  log(`fatal: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
