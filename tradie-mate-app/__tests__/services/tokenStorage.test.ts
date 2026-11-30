import { MMKV } from 'react-native-mmkv'
import * as Keychain from 'react-native-keychain'
import { TokenStorage } from '../../src/services/tokenStorage'

const legacy = jest.mocked(MMKV).mock.results[0].value
const credential = { token: 'test-session', tradieId: 'tradie-a' }
const keychainOptions = { service: 'com.tradiemate.session' }

beforeEach(async () => {
  await TokenStorage.clearSession()
  legacy.clearAll()
  jest.clearAllMocks()
})

function seedLegacyCredential() {
  legacy.set('access_token', credential.token)
  legacy.set('refresh_token', credential.token)
  legacy.set('tradie_id', credential.tradieId)
}

it('moves only the access token into secure storage and removes both legacy copies', async () => {
  seedLegacyCredential()

  await expect(TokenStorage.loadSession()).resolves.toEqual(credential)
  expect(TokenStorage.getAccessToken()).toBeNull()
  expect(await Keychain.getGenericPassword(keychainOptions)).toMatchObject({
    username: credential.tradieId,
    password: credential.token,
  })
  expect(legacy.getString('access_token')).toBeUndefined()
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('keeps a failed migration resumable without using the legacy token for requests', async () => {
  seedLegacyCredential()
  jest.mocked(Keychain.setGenericPassword).mockRejectedValueOnce(new Error('Device locked'))

  await expect(TokenStorage.loadSession()).rejects.toThrow('Device locked')
  expect(TokenStorage.getAccessToken()).toBeNull()
  expect(legacy.getString('access_token')).toBe(credential.token)

  await expect(TokenStorage.loadSession()).resolves.toEqual(credential)
  expect(legacy.getString('access_token')).toBeUndefined()
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('prefers the secure credential after a partially completed migration', async () => {
  seedLegacyCredential()
  await Keychain.setGenericPassword('tradie-b', 'new-session', keychainOptions)

  await expect(TokenStorage.loadSession()).resolves.toEqual({ token: 'new-session', tradieId: 'tradie-b' })
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('retries a failed secure reset before restoring a credential', async () => {
  await TokenStorage.saveSession(credential, 'Sam')
  jest.mocked(Keychain.resetGenericPassword).mockRejectedValueOnce(new Error('Device locked'))

  await expect(TokenStorage.clearSession()).rejects.toThrow('Device locked')
  expect(TokenStorage.getAccessToken()).toBeNull()
  await expect(TokenStorage.loadSession()).resolves.toBeNull()
})
