/**
 * Vitest config for backend unit tests (TASK_BOARD T3.10 / T7.1).
 * Node environment — tests cover pure money/calc/normalization logic and never touch a DB.
 * The `@/` alias mirrors tsconfig so imports match app code.
 */
import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // setupFiles run before any test module is imported, so dummy env is in place
    // by the time pure helpers transitively pull in @/lib/env and @/lib/db.
    setupFiles: ['./tests/setup.ts'],
    // Keep DB-bound modules out of unit runs; we only import pure helpers.
    globals: false,
  },
});
