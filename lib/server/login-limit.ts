import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { loginAttempts } from '@/lib/db/schema';

export const LOGIN_ATTEMPT_LIMIT = 10;

/** Atomic, persistent fixed window shared by all instances and supplied usernames.
 * Count all attempts, including successful ones, to avoid reset/concurrency races.
 * A single row bounds storage and rotating IPs/usernames cannot evade the limit.
 */
export async function consumeLoginAttempt(): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO ${loginAttempts} (key, attempts, reset_at)
    VALUES ('single-user', 1, now() + interval '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN ${loginAttempts.resetAt} <= now() THEN 1 ELSE ${loginAttempts.attempts} + 1 END,
      reset_at = CASE WHEN ${loginAttempts.resetAt} <= now() THEN now() + interval '15 minutes' ELSE ${loginAttempts.resetAt} END
    WHERE ${loginAttempts.attempts} < ${LOGIN_ATTEMPT_LIMIT} OR ${loginAttempts.resetAt} <= now()
    RETURNING key
  `);
  return rows.length === 1;
}
