import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

// Force a single React copy (panel-local and workspace-root installs otherwise differ).
const rootModules = resolve(process.cwd(), '../../node_modules')

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      'react/jsx-runtime': resolve(rootModules, 'react/jsx-runtime'),
      'react/jsx-dev-runtime': resolve(rootModules, 'react/jsx-dev-runtime'),
      react: resolve(rootModules, 'react'),
      'react-dom': resolve(rootModules, 'react-dom'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['{app,components,config,lib}/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
})
