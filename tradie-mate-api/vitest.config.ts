import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Runs before every test file: blocks non-loopback database/Redis URLs (ADR-0042 B0).
    setupFiles: ['./tests/setup/env-guard.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    teardownTimeout: 15_000,
    pool: 'forks',
    fileParallelism: false,
  },
})
