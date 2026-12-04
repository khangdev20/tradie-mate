import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Runs before every test file: blocks non-loopback database/Redis URLs (ADR-0042 B0).
    setupFiles: ['./tests/setup/env-guard.ts'],
  },
})
