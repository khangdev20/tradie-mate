import { MMKV } from 'react-native-mmkv'

const preferences = new MMKV({ id: 'app-preferences' })

export type SignInTab = 'mobile' | 'email'

/** Non-secret sign-in preferences. Never store tokens or passwords here. */
export const AuthPreferences = {
  getSignInTab: (): SignInTab => (preferences.getString('sign_in_tab') === 'email' ? 'email' : 'mobile'),
  setSignInTab: (tab: SignInTab): void => {
    preferences.set('sign_in_tab', tab)
  },
}
