import api, { ApiError } from '../../src/services/apiService'
import { TokenStorage } from '../../src/services/tokenStorage'
import { useOfflineQueueStore } from '../../src/hooks/useOfflineQueue'
import { useAuthStore } from '../../src/store/auth.store'

function context(id: string, profileId = 'personal') {
  const profile = { id: profileId, orgId: `${profileId}-org`, orgName: 'Fixture', role: 'owner' as const }
  return { account: { id, firstName: 'Fixture', lastName: 'Tradie' }, profiles: [profile], activeProfile: profile }
}

describe('offline queue session ownership', () => {
  beforeEach(async () => {
    await TokenStorage.clearSession()
    useOfflineQueueStore.getState().clearQueue()
    useAuthStore.setState({ tradieId: null, profileContext: null, profileContextCurrent: false, profileNotice: null })
  })

  afterEach(() => jest.restoreAllMocks())

  it('keeps expired and unowned actions and replays only the signed-in account’s actions', async () => {
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    expect(addToQueue('CREATE_JOB', { title: 'Unscoped' })).toBe(false)
    useOfflineQueueStore.setState({
      queue: [{ id: 'legacy', idempotencyKey: 'legacy', action: 'CREATE_JOB', payload: { title: 'Legacy' }, timestamp: '2026-12-04T00:00:00Z' }],
    })
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    addToQueue('CREATE_JOB', { title: 'Account A' })
    const originalKey = useOfflineQueueStore.getState().queue[1].idempotencyKey
    const post = jest.spyOn(api, 'post')
      .mockRejectedValueOnce(new ApiError('Expired', 401, 'UNAUTHORIZED'))
      .mockRejectedValueOnce(new ApiError('Profile changed', 409, 'PROFILE_ENDED'))
      .mockResolvedValue({ success: true, data: { results: [{ status: 'SUCCESS' }] } })

    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(useOfflineQueueStore.getState().queue).toHaveLength(2)
    expect(useOfflineQueueStore.getState().queue[1].retryCount).toBeUndefined()

    TokenStorage.activateSession({ tradieId: 'b', token: 'token-b' })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)

    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a-new' })
    useAuthStore.setState({ profileContextCurrent: false })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContextCurrent: true, profileContext: context('a', 'team') })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContext: context('a') })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(useOfflineQueueStore.getState().queue[1].retryCount).toBeUndefined()
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post).toHaveBeenLastCalledWith('/sync', {
      orgId: 'personal-org',
      profileId: 'personal',
      queue: [expect.objectContaining({ idempotencyKey: originalKey })],
    }, { headers: { Authorization: 'Bearer token-a-new', 'X-Expected-Profile-Id': 'personal' } })
    expect(useOfflineQueueStore.getState().queue).toHaveLength(1)
    expect(useOfflineQueueStore.getState().queue[0].tradieId).toBeUndefined()
  })

  it('coalesces profile refreshes for one session and pauses sync after a refused write', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a', 'team'), profileContextCurrent: true })
    const get = jest.spyOn(api, 'get').mockResolvedValue({ success: true, data: context('a') })
    const first = useAuthStore.getState().refreshProfileContext('changed')
    const second = useAuthStore.getState().refreshProfileContext('writePaused')
    expect(second).toBe(first)
    await first
    expect(get).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState()).toMatchObject({
      profileContextCurrent: true, profileNotice: 'writePaused', profileContext: context('a'),
    })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    addToQueue('CREATE_JOB', { title: 'Account A' })
    const post = jest.spyOn(api, 'post')
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).not.toHaveBeenCalled()
    expect(useOfflineQueueStore.getState().queue).toHaveLength(1)
  })

  it('discards a profile response from an earlier login', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a' })
    jest.spyOn(api, 'get').mockImplementation(async () => {
      TokenStorage.activateSession({ tradieId: 'b', token: 'token-b' })
      useAuthStore.setState({ tradieId: 'b', profileContext: context('b'), profileContextCurrent: true })
      return { success: true, data: context('a') }
    })
    await useAuthStore.getState().refreshProfileContext()
    expect(useAuthStore.getState().profileContext).toEqual(context('b'))
  })
})
