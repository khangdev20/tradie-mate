import React, { useCallback, useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '@tradiemate/ui-native'
import { Button } from '@tradiemate/ui-native'
import { PhoneField, TextField } from '@tradiemate/ui-native'
import { AppleIcon, GoogleIcon } from '../../components/icons'
import { AppConfig } from '../../constants/config'
import { ApiError } from '../../services/apiService'
import { AuthPreferences, type SignInTab } from '../../services/authPreferences'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles, useTheme } from '@tradiemate/ui-native'
import { AuthMessage } from './AuthMessage'
import { SignInHero } from './SignInHero'
import {
  continueOnboarding,
  isOffline,
  isValidEmail,
  isValidMobile,
  normaliseMobileInput,
  toE164,
  waitMinutes,
} from './authForm'

export const LoginScreen = ({ navigation, route }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { colors } = useTheme()
  const { loginWithGoogle, loginWithApple, loginWithEmail, sendOtp, isLoading, needsReauth, error, clearError } =
    useAuthStore()

  const [tab, setTab] = useState<SignInTab>(() => route?.params?.tab ?? AuthPreferences.getSignInTab())
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [phoneError, setPhoneError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [message, setMessage] = useState('')
  const [locked, setLocked] = useState(false)
  const [pending, setPending] = useState<'mobile' | 'email' | null>(null)
  const phoneRef = useRef<TextInput>(null)
  const emailRef = useRef<TextInput>(null)
  const passwordRef = useRef<TextInput>(null)

  const clearMessages = useCallback(() => {
    clearError()
    setMessage('')
    setPhoneError('')
    setEmailError('')
    setPasswordError('')
  }, [clearError])

  useEffect(() => {
    clearError()
  }, [clearError])

  const selectTab = useCallback((next: SignInTab, focus = true) => {
    setTab(next)
    AuthPreferences.setSignInTab(next)
    setLocked(false)
    clearMessages()
    if (focus) requestAnimationFrame(() => (next === 'mobile' ? phoneRef : emailRef).current?.focus())
  }, [clearMessages])

  // "Sign in with your mobile" on Forgot password opens this screen on the Mobile tab.
  const requestedTab: SignInTab | undefined = route?.params?.tab
  useEffect(() => {
    if (requestedTab) selectTab(requestedTab, false)
  }, [requestedTab, selectTab])

  const submitMobile = async () => {
    if (pending) return
    clearMessages()
    if (!isValidMobile(phone)) {
      setPhoneError(t('auth.mobileInvalid'))
      phoneRef.current?.focus()
      return
    }
    setPending('mobile')
    try {
      const number = toE164(phone)
      await sendOtp(number)
      navigation.navigate('OTP', { phone: number, mode: 'signIn' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_PHONE_NUMBER') {
        setPhoneError(t('auth.mobileInvalid'))
        phoneRef.current?.focus()
      } else if (isOffline(err)) {
        setMessage(t('auth.offline'))
      } else if (err instanceof ApiError && err.retryAfter) {
        setMessage(t('auth.otpWait', { count: err.retryAfter }))
      } else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setMessage(t('auth.rateLimited'))
      } else {
        setMessage(t('auth.otpSendFailed'))
      }
    } finally {
      setPending(null)
    }
  }

  const submitEmail = async () => {
    if (pending || locked) return
    clearMessages()
    if (!isValidEmail(email)) {
      setEmailError(t('auth.emailInvalid'))
      emailRef.current?.focus()
      return
    }
    if (!password) {
      setPasswordError(t('auth.passwordRequired'))
      passwordRef.current?.focus()
      return
    }
    setPending('email')
    try {
      await loginWithEmail(email.trim(), password)
      continueOnboarding(navigation)
    } catch (err) {
      clearError()
      if (err instanceof ApiError && err.code === 'INVALID_CREDENTIALS') {
        setPasswordError(t('auth.credentialsInvalid'))
        passwordRef.current?.focus()
      } else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setLocked(true)
        setMessage(err.retryAfter
          ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) })
          : t('auth.loginLockedDefault'))
      } else if (isOffline(err)) {
        setMessage(t('auth.offline'))
      } else if (err instanceof ApiError && err.code === 'AUTH_UNAVAILABLE') {
        setMessage(t('auth.authUnavailable'))
      } else {
        setMessage(t('auth.signInFailed'))
      }
    } finally {
      setPending(null)
    }
  }

  const social = async (signIn: typeof loginWithGoogle) => {
    clearMessages()
    try {
      const { is_new_user, tradie_id } = await signIn()
      if (tradie_id) continueOnboarding(navigation, is_new_user)
    } catch {
      // The store keeps the message in `error`, shown above.
    }
  }

  const busy = isLoading || pending !== null
  const notice = message || error
  const openLegal = (page: 'terms' | 'privacy') => {
    Linking.openURL(`${AppConfig.webUrl}/${page}`).catch(() => {})
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" bounces={false}>
          <SignInHero navigation={navigation} />
          <View style={styles.sheet}>

            {needsReauth ? <AuthMessage message={t('auth.sessionEnded')} /> : null}

            <View accessibilityRole="radiogroup" accessibilityLabel={t('auth.signInWith')} style={styles.toggle}>
              {(['mobile', 'email'] as const).map((option) => {
                const checked = tab === option
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={t(option === 'mobile' ? 'auth.tabMobile' : 'auth.tabEmail')}
                    accessibilityState={{ checked }}
                    disabled={busy}
                    onPress={() => !checked && selectTab(option)}
                    style={[styles.option, checked && styles.optionChecked]}
                  >
                    <AppText variant="label" weight={checked ? '600' : '500'} tone={checked ? 'default' : 'muted'}>
                      {t(option === 'mobile' ? 'auth.tabMobile' : 'auth.tabEmail')}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>

            {tab === 'mobile' ? (
              <View style={styles.form}>
                <PhoneField
                  ref={phoneRef}
                  label={t('auth.phoneLabel')}
                  accessibilityLabel={t('auth.phoneAccessibleLabel')}
                  placeholder="412 345 678"
                  autoComplete="tel-national"
                  textContentType="telephoneNumber"
                  value={phone}
                  error={phoneError}
                  hint={t('auth.mobileHint')}
                  returnKeyType="go"
                  onChangeText={(text) => {
                    setPhone(normaliseMobileInput(text))
                    setPhoneError('')
                    setMessage('')
                  }}
                  onSubmitEditing={submitMobile}
                />
                {notice ? <AuthMessage message={notice} /> : null}
                <Button
                  label={pending === 'mobile' ? t('auth.sendingCode') : t('auth.textMeCode')}
                  loading={pending === 'mobile'}
                trailingIcon="arrowRight"
                  disabled={busy && pending !== 'mobile'}
                  onPress={submitMobile}
                />
              </View>
            ) : (
              <View style={styles.form}>
                {locked && notice ? <AuthMessage message={notice} /> : null}
                <TextField
                  ref={emailRef}
                  label={t('auth.emailLabel')}
                  keyboardType="email-address"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  value={email}
                  error={emailError}
                  returnKeyType="next"
                  onChangeText={(text) => {
                    setEmail(text)
                    setEmailError('')
                  }}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                <TextField
                  ref={passwordRef}
                  label={t('auth.passwordLabel')}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  textContentType="password"
                  editable={!locked}
                  value={password}
                  error={passwordError}
                  returnKeyType="go"
                  onChangeText={(text) => {
                    setPassword(text)
                    setPasswordError('')
                  }}
                  onSubmitEditing={submitEmail}
                  trailing={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                      onPress={() => setShowPassword((value) => !value)}
                      style={styles.reveal}
                    >
                      <AppText variant="label" weight="500" tone="muted">
                        {t(showPassword ? 'auth.hide' : 'auth.show')}
                      </AppText>
                    </Pressable>
                  }
                />
                <Button
                  label={t('auth.forgotPasswordLink')}
                  variant="text"
                  size="sm"
                  role="link"
                  onPress={() => navigation.navigate('ForgotPassword')}
                />
                {!locked && notice ? <AuthMessage message={notice} /> : null}
                <Button
                  label={pending === 'email' ? t('auth.signingIn') : t('auth.signIn')}
                  loading={pending === 'email'}
                trailingIcon="arrowRight"
                  disabled={locked || (busy && pending !== 'email')}
                  onPress={submitEmail}
                />
              </View>
            )}

            <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.rule} />
              <AppText variant="label" tone="muted">{t('auth.orContinueWith')}</AppText>
              <View style={styles.rule} />
            </View>
            <View style={styles.socials}>
              {Platform.OS === 'ios' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('auth.continueApple')}
                  disabled={busy}
                  onPress={() => social(loginWithApple)}
                  style={[styles.social, styles.apple, busy && styles.dim]}
                >
                  <AppleIcon size={20} color={colors.onInverse} />
                  <AppText variant="button" tone="onInverse">{t('auth.continueApple')}</AppText>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={Platform.OS === 'ios' ? t('auth.continueGoogle') : t('auth.continueGoogleFull')}
                disabled={busy}
                onPress={() => social(loginWithGoogle)}
                style={[styles.social, styles.google, busy && styles.dim]}
              >
                <GoogleIcon size={20} />
                <AppText variant="button">
                  {Platform.OS === 'ios' ? t('auth.continueGoogle') : t('auth.continueGoogleFull')}
                </AppText>
              </Pressable>
            </View>

            <View style={styles.footer}>
              <AppText variant="caption" tone="muted" align="center">{t('auth.noCut')}</AppText>
              <View style={styles.footerRow}>
                <AppText variant="label" tone="muted">{t('auth.newHere')}</AppText>
                <Button
                  label={t('auth.createAccount')}
                  variant="text"
                  size="sm"
                  role="link"
                  onPress={() => { clearMessages(); navigation.navigate('Register') }}
                />
              </View>
              <View style={styles.footerRow}>
                <Button label={t('auth.terms')} variant="text" size="sm" role="link" onPress={() => openLegal('terms')} />
                <AppText variant="label" tone="muted" importantForAccessibility="no">·</AppText>
                <Button label={t('auth.privacy')} variant="text" size="sm" role="link" onPress={() => openLegal('privacy')} />
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  scroll: { flexGrow: 1 },
  // The form sits on a sheet that overlaps the green header.
  sheet: {
    flexGrow: 1,
    marginTop: -t.space.l,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: t.colors.bg,
    padding: t.space.l,
    gap: t.space.m,
  },
  toggle: {
    flexDirection: 'row',
    gap: t.space.xs,
    padding: t.space.xs,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fillSoft,
  },
  option: {
    flex: 1,
    minHeight: t.size.touch,
    borderRadius: t.radius.segment,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionChecked: {
    backgroundColor: t.colors.segmentSelected,
    borderColor: t.colors.hairline,
  },
  form: { gap: t.space.m },
  reveal: { minWidth: t.size.touch, minHeight: t.size.touch, alignItems: 'center', justifyContent: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, marginTop: t.space.s },
  rule: { flex: 1, height: 1, backgroundColor: t.colors.hairline },
  socials: { flexDirection: 'row', gap: t.space.sm },
  social: {
    flex: 1,
    minHeight: t.size.buttonMd,
    borderRadius: t.radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.s,
  },
  apple: { backgroundColor: t.colors.inverse },
  google: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.hairlineStrong },
  dim: { opacity: 0.45 },
  footer: { marginTop: t.space.m, gap: t.space.xs, alignItems: 'center' },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.s },
}))
