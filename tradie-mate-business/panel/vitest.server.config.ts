import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['server/test/**/*.test.ts'],
    // Runs before every test file: blocks non-loopback database/Redis URLs (ADR-0042 B0).
    setupFiles: ['./server/test/setup-env-guard.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 60_000,
    pool: 'forks',
    fileParallelism: false,
  },
})
