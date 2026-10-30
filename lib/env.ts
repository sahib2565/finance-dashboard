/**
 * Validated environment variables (server-only).
 * Importing this module guarantees required config is present and well-formed,
 * or the process fails fast with a clear message.
 */
import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  MARKET_DATA_PROVIDER: z.enum(['finnhub', 'twelvedata', 'yahoo']).default('yahoo'),
  MARKET_DATA_API_KEY: z.string().optional(),
  PRICE_REFRESH_MINUTES: z.coerce.number().int().positive().default(15),
  // Login credentials are validated on demand in lib/auth.ts, not during builds.
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type Env = z.infer<typeof EnvSchema>;

function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('❌ Invalid environment variables:\n', parsed.error.toString());
    throw new Error('Invalid environment variables. See logs above.');
  }
  return parsed.data;
}

export const env = loadEnv();
