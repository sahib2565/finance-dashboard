/**
 * Drizzle database client (postgres.js driver).
 * Works against both a self-hosted Postgres container and Neon (pooled) using the
 * same DATABASE_URL. `prepare: false` keeps it compatible with transaction poolers.
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { env } from '@/lib/env';
import * as schema from './schema';

const client = postgres(env.DATABASE_URL, { prepare: false });

export const db = drizzle(client, { schema });
export { schema };
