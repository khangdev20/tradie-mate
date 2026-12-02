import { getStateFromPath, type LinkingOptions } from '@react-navigation/native'
import { AppConfig } from '../../constants/config'
import type { RootStackParamList } from './types'

/**
 * Reset links open ResetPassword from either form:
 *   https://<web domain>/reset-password?token=…   (universal / app link, sent in the email)
 *   tradiemate://auth/reset-password?token=…      (dev builds and fallback)
 * The custom scheme carries an `auth/` prefix; drop it so both map to one path.
 */
export const normaliseLinkPath = (path: string) => path.replace(/^\/?auth\/reset-password/, '/reset-password')

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['tradiemate://', AppConfig.webUrl],
  config: {
    screens: {
      Auth: {
        initialRouteName: 'Login',
        screens: {
          ResetPassword: 'reset-password',
        },
      },
    },
  },
  getStateFromPath: (path, options) => getStateFromPath(normaliseLinkPath(path), options),
}
