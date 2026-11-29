import { z } from 'zod'

/** Theme / whole-site style (ADR + spec "Whole site style"). */
export const siteTheme = z.object({
  trade: z.enum(['plumber', 'electrician', 'carpenter', 'painter', 'landscaper', 'roofer']).optional(),
  brandColor: z.string().regex(/^#([0-9a-fA-F]{6})$/),
  buttonShape: z.enum(['square', 'rounded', 'pill']).default('rounded'),
  logoKey: z.string().optional(),
  stickyCallBar: z.boolean().default(true),
})
export type SiteTheme = z.infer<typeof siteTheme>
