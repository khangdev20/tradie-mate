import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import './src/config/env.ts'

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    ssr: {
      // Các package workspace là CJS build (dùng __exportStar); để chúng được
      // require lúc chạy thay vì phân tích tĩnh named-export (tránh "not exported").
      external: ['@tradiemate/site-schema', '@tradiemate/site-sections'],
    },
  },
})
