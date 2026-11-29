import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import './src/config/env.ts'

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    ssr: {
      // The workspace packages are CJS builds (using __exportStar); keep them
      // required at runtime instead of statically analysed for named exports (avoids "not exported").
      external: ['@tradiemate/site-schema', '@tradiemate/site-sections'],
    },
  },
})
