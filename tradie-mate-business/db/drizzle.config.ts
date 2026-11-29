import 'dotenv/config'
import type { Config } from 'drizzle-kit'
import { z } from 'zod'

const result = z.string().url().regex(/^postgres(?:ql)?:\/\//).safeParse(process.env.BUSINESS_DIRECT_DATABASE_URL)

if (!result.success) {
  console.error('Invalid BUSINESS_DIRECT_DATABASE_URL: expected a direct PostgreSQL URL')
  process.exit(1)
}

export default {
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: result.data },
  strict: true,
  verbose: true,
} satisfies Config
