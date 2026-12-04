import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('OnboardingService.completeProfile', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('advances an existing PHONE_VERIFIED tradie to PROFILE_SUBMITTED', async () => {
    const existing = {
      id: 'tradie-dave',
      authUserId: 'auth-dave',
      onboardingStatus: 'PHONE_VERIFIED',
      abnEntityName: null,
      abnVerificationStatus: 'UNVERIFIED',
    }
    const updated = {
      ...existing,
      onboardingStatus: 'PROFILE_SUBMITTED',
      abnEntityName: 'DAVE PLUMBING PTY LTD',
      abnVerificationStatus: 'VERIFIED',
    }

    const updateSet = vi.fn(() => ({
      where: vi.fn(() => ({
        returning: vi.fn().mockResolvedValue([updated]),
      })),
    }))
    const insertValues = vi.fn()
    const dbMock = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn().mockResolvedValue([existing]),
          })),
        })),
      })),
      update: vi.fn(() => ({ set: updateSet })),
      insert: vi.fn(() => ({
        values: (...args: unknown[]) => {
          insertValues(...args)
          return { onConflictDoNothing: vi.fn().mockResolvedValue(undefined) }
        },
      })),
      transaction: vi.fn(async (run: (tx: typeof dbMock) => unknown) => run(dbMock)),
    }

    vi.doMock('../../src/config/db', () => ({ db: dbMock }))
    vi.doMock('../../src/services/abn.service', () => ({
      ABNService: {
        validateLuhn: vi.fn().mockReturnValue(true),
        clean: vi.fn((abn: string) => abn.replace(/\s/g, '')),
        lookup: vi.fn().mockResolvedValue({
          active: true,
          entityName: 'DAVE PLUMBING PTY LTD',
          gstRegistered: true,
        }),
      },
    }))
    vi.doMock('../../src/domain/legal', () => ({
      validateLegalConsent: vi.fn().mockReturnValue(null),
    }))

    const { OnboardingService } = await import('../../src/services/onboarding.service')
    const result = await OnboardingService.completeProfile({
      authUserId: 'auth-dave',
      first_name: 'Dave',
      last_name: 'Plumber',
      email: 'test@tradiemate.com',
      phone: '+61412345678',
      trade_type: 'PLUMBER',
      business_name: 'Dave Plumber',
      abn: '51824753556',
      has_public_liability: true,
      legal_consent: {
        terms_version: '2026-11-29',
        privacy_version: '2026-11-29',
        disclaimer_version: '2026-11-29',
        accepted_at: '2026-12-01T05:00:00.000Z',
      },
    })

    expect(updateSet).toHaveBeenCalled()
    expect(result).toMatchObject({
      tradie_id: 'tradie-dave',
      onboarding_status: 'PROFILE_SUBMITTED',
      already_existed: true,
      abn_verification_status: 'VERIFIED',
    })
    // Auth method + onboarding event inserts; no second tradie insert.
    expect(insertValues).toHaveBeenCalledTimes(2)
  })

  it('is idempotent once the profile is already past phone verification', async () => {
    const existing = {
      id: 'tradie-dave',
      authUserId: 'auth-dave',
      onboardingStatus: 'PROFILE_SUBMITTED',
      abnEntityName: 'DAVE PLUMBING PTY LTD',
      abnVerificationStatus: 'VERIFIED',
    }

    const update = vi.fn()
    const dbMock = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn().mockResolvedValue([existing]),
          })),
        })),
      })),
      update,
      insert: vi.fn(),
    }

    vi.doMock('../../src/config/db', () => ({ db: dbMock }))
    vi.doMock('../../src/services/abn.service', () => ({
      ABNService: {
        validateLuhn: vi.fn(),
        clean: vi.fn(),
        lookup: vi.fn(),
      },
    }))
    vi.doMock('../../src/domain/legal', () => ({
      validateLegalConsent: vi.fn(),
    }))

    const { OnboardingService } = await import('../../src/services/onboarding.service')
    const result = await OnboardingService.completeProfile({
      authUserId: 'auth-dave',
      first_name: 'Dave',
      last_name: 'Plumber',
      email: 'test@tradiemate.com',
      phone: '+61412345678',
      trade_type: 'PLUMBER',
      business_name: 'Dave Plumber',
      abn: '51824753556',
      has_public_liability: true,
      legal_consent: {
        terms_version: '2026-11-29',
        privacy_version: '2026-11-29',
        disclaimer_version: '2026-11-29',
        accepted_at: '2026-12-01T05:00:00.000Z',
      },
    })

    expect(update).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      tradie_id: 'tradie-dave',
      onboarding_status: 'PROFILE_SUBMITTED',
      already_existed: true,
    })
  })
})
