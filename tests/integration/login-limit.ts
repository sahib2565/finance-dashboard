/** Run only against the disposable local securitytest database; never loads .env. */
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { consumeLoginAttempt, LOGIN_ATTEMPT_LIMIT } from '../../lib/server/login-limit';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  assert.equal(url.pathname, '/securitytest');
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
  const sql = postgres(url.toString());
  try {
    await sql`delete from login_attempts`;
    const decisions = await Promise.all(Array.from({ length: 30 }, () => consumeLoginAttempt()));
    assert.equal(decisions.filter(Boolean).length, LOGIN_ATTEMPT_LIMIT, 'concurrent requests must not exceed the shared limit');
    assert.equal(await consumeLoginAttempt(), false);
    const [row] = await sql`select attempts from login_attempts`;
    assert.equal(row.attempts, LOGIN_ATTEMPT_LIMIT);
    await sql`update login_attempts set reset_at = now() - interval '1 second'`;
    assert.equal(await consumeLoginAttempt(), true, 'a new window should admit attempts');
    const [reset] = await sql`select attempts from login_attempts`;
    assert.equal(reset.attempts, 1);
    console.log('Login limit integration passed: concurrent ceiling, persistence, expiry.');
    await sql`delete from login_attempts`;
  } finally { await sql.end(); }
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
