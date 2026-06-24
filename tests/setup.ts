/**
 * Test setup: provide dummy env so modules that transitively import `@/lib/env`
 * and `@/lib/db` load without error. postgres.js connects lazily (only on the first
 * query), so a placeholder DATABASE_URL is safe — unit tests never run a query.
 */
process.env.DATABASE_URL ||= 'postgres://test:test@localhost:5432/test';
process.env.MARKET_DATA_PROVIDER ||= 'yahoo';
// NODE_ENV is set to 'test' by the vitest runner; assigning it here is a TS read-only error.
