import { z } from 'zod'

/** Shared API error body — same shape as core and Business API. */
export const apiErrorSchema = z.object({
  error: z.string(),
  code: z.string(),
  details: z.unknown().optional(),
})

export type ApiErrorBody = z.infer<typeof apiErrorSchema>
