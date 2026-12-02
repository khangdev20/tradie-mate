import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { Icon } from '../../components/ds/Icon'
import { TextField } from '../../components/ds/TextField'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles, useTheme } from '../../theme'
import { AuthMessage } from './AuthMessage'
import { isOffline, waitMinutes } from './authForm'
import { PasswordLevel, isPasswordLevel } from './PasswordLevel'

type Phase = 'form' | 'done' | 'expired'

export const ResetPasswordScreen = ({ route, navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { colors } = useTheme()
  const { resetPassword, isLoading } = useAuthStore()
  // The token lives in memory only. It is read once, then cleared from the route so it is not kept in navigation state.
  const [token, setToken] = useState<string>(() => route?.params?.token ?? '')
  const [phase, setPhase] = useState<Phase>(() => (route?.params?.token ? 'form' : 'expired'))
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const passwordRef = useRef<TextInput>(null)
  const heading = useRef<View>(null)
  const incoming: string | undefined = route?.params?.token

  useEffect(() => {
    if (!incoming) return
    setToken(incoming)
    setPhase('form')
    setPassword('')
    setError('')
    setMessage('')
    navigation.setParams({ token: '' })
  }, [incoming, navigation])

  useEffect(() => {
    if (phase === 'form') return
    const handle = heading.current ? findNodeHandle(heading.current) : null
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle)
  }, [phase])

  const toSignIn = () => navigation.navigate('Login', { tab: 'email' })

  async function save() {
    if (isLoading) return
    setError('')
    setMessage('')
    if (!isPasswordLevel(password)) {
      setError(t('auth.passwordRulesIncomplete'))
      passwordRef.current?.focus()
      return
    }
    try {
      await resetPassword(token, password)
      setToken('')
      setPassword('')
      setPhase('done')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RESET_TOKEN_INVALID') {
        setToken('')
        setPassword('')
        setPhase('expired')
      } else if (err instanceof ApiError && err.code === 'WEAK_PASSWORD') {
        setError(t('auth.weakPassword'))
        passwordRef.current?.focus()
      } else if (isOffline(err)) {
        setMessage(t('auth.offline'))
      } else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setMessage(err.retryAfter ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) }) : t('auth.rateLimited'))
      } else {
        setMessage(t('auth.resetFailed'))
      }
    }
  }

  const brand = <AppText variant="navTitle" tone="accent" style={styles.brand}>TradieMate</AppText>

  if (phase === 'expired') {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          {brand}
          <View style={styles.header}>
            <View ref={heading} accessible accessibilityRole="header">
              <AppText variant="title">{t('auth.linkExpiredHeading')}</AppText>
            </View>
            <AppText tone="muted">{t('auth.linkExpiredDescription')}</AppText>
          </View>
          <View style={styles.actions}>
            <Button label={t('auth.sendNewLink')} onPress={() => navigation.navigate('ForgotPassword')} />
            <Button label={t('auth.backToSignIn')} variant="text" size="sm" role="link" style={styles.center} onPress={toSignIn} />
          </View>
        </ScrollView>
      </SafeAreaView>
    )
  }

  if (phase === 'done') {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          {brand}
          <View style={styles.check} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="check" size={28} color={colors.accentText} />
          </View>
          <View style={styles.centered}>
            <View ref={heading} accessible accessibilityRole="header">
              <AppText variant="title" align="center">{t('auth.resetDoneHeading')}</AppText>
            </View>
            <AppText tone="muted" align="center">{t('auth.resetDoneDescription')}</AppText>
          </View>
          <View style={styles.actions}>
            <Button label={t('auth.signIn')} onPress={toSignIn} />
          </View>
        </ScrollView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {brand}
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">{t('auth.newPasswordHeading')}</AppText>
          </View>
          <TextField
            ref={passwordRef}
            label={t('auth.newPasswordLabel')}
            autoFocus
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            value={password}
            error={error}
            returnKeyType="go"
            onChangeText={(text) => { setPassword(text); setError(''); setMessage('') }}
            onSubmitEditing={save}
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
          <PasswordLevel password={password} />
          {message ? <AuthMessage message={message} /> : null}
          <View style={styles.actions}>
            <Button label={t('auth.savePassword')} loading={isLoading} onPress={save} />
            <Button label={t('auth.backToSignIn')} variant="text" size="sm" role="link" style={styles.center} onPress={toSignIn} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, padding: t.space.l, gap: t.space.m },
  brand: { minHeight: t.size.touch, textAlignVertical: 'center', paddingTop: t.space.sm },
  header: { gap: t.space.s, marginVertical: t.space.s },
  centered: { gap: t.space.s, alignItems: 'center' },
  check: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    marginTop: t.space.l,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reveal: { minWidth: t.size.touch, minHeight: t.size.touch, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: 'auto', gap: t.space.sm, paddingTop: t.space.m },
  center: { alignSelf: 'center' },
}))
