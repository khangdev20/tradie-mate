import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

describe('/dashboard/track', () => {
  it('returns not-found and is not wired to public track', async () => {
    const { default: TrackPage } = await import('./page')
    expect(() => TrackPage()).toThrow('NEXT_NOT_FOUND')
  })
})
