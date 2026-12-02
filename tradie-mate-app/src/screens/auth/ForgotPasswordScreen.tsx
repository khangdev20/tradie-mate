import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { Icon } from '../../components/ds/Icon'
import { IconButton } from '../../components/ds/IconButton'
import { TextField } from '../../components/ds/TextField'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles, useTheme } from '../../theme'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidEmail, waitMinutes } from './authForm'

const resendCooldown = 30

const clock = (seconds: number) => `0:${String(seconds).padStart(2, '0')}`

export const ForgotPasswordScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { colors } = useTheme()
  const { forgotPassword, isLoading } = useAuthStore()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('')
  const [sent, setSent] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [remaining, setRemaining] = useState(0)
  const emailRef = useRef<TextInput>(null)
  const heading = useRef<View>(null)
  const inProgress = useRef(false)

  useEffect(() => {
    if (!resendAt) return
    const update = () => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setRemaining(seconds)
      return seconds
    }
    if (update() === 0) return
    const interval = setInterval(() => {
      if (update() === 0) clearInterval(interval)
    }, 1000)
    return () => clearInterval(interval)
  }, [resendAt])

  // Move the screen reader to "Check your inbox" once it appears.
  useEffect(() => {
    if (!sent) return
    const handle = heading.current ? findNodeHandle(heading.current) : null
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle)
  }, [sent])

  const backToSignIn = () => navigation.navigate('Login')

  async function send(again = false) {
    if (inProgress.current) return
    setMessage('')
    setStatus('')
    setEmailError('')
    if (!isValidEmail(email)) {
      setEmailError(t('auth.emailInvalid'))
      emailRef.current?.focus()
      return
    }
    inProgress.current = true
    try {
      await forgotPassword(email)
      setResendAt(Date.now() + resendCooldown * 1000)
      setRemaining(resendCooldown)
      setSent(true)
      if (again) setStatus(t('auth.resetLinkSent'))
    } catch (err) {
      if (isOffline(err)) setMessage(t('auth.offline'))
      else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setMessage(err.retryAfter ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) }) : t('auth.rateLimited'))
        if (err.retryAfter) setResendAt(Date.now() + err.retryAfter * 1000)
      } else setMessage(t('auth.resetSendFailed'))
    } finally {
      inProgress.current = false
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <IconButton
              icon="chevronLeft"
              appearance="soft"
              accessibilityLabel={sent ? t('auth.differentEmail') : t('auth.back')}
              onPress={() => {
                if (sent) {
                  setSent(false)
                  setMessage('')
                  setStatus('')
                } else if (navigation.canGoBack()) navigation.goBack()
                else backToSignIn()
              }}
            />
            <AppText variant="label" tone="muted">{t('auth.forgotStep')}</AppText>
          </View>

          {sent ? (
            <>
              <View style={styles.mail} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="mail" size={32} color={colors.accentText} />
              </View>
              <View style={styles.centered}>
                <View ref={heading} accessible accessibilityRole="header">
                  <AppText variant="title" align="center">{t('auth.inboxHeading')}</AppText>
                </View>
                <AppText tone="muted" align="center">{t('auth.inboxDescription', { email: email.trim() })}</AppText>
              </View>
              {message ? <AuthMessage message={message} /> : null}
              {status ? <AuthMessage message={status} tone="muted" /> : null}
              <View style={styles.actions}>
                <Button label={t('auth.backToSignIn')} onPress={backToSignIn} />
                <Button
                  label={remaining > 0 ? t('auth.sendAgainIn', { time: clock(remaining) }) : t('auth.sendAgain')}
                  variant="text"
                  size="sm"
                  disabled={remaining > 0 || isLoading}
                  loading={isLoading}
                  style={styles.again}
                  onPress={() => send(true)}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.header}>
                <AppText variant="title" accessibilityRole="header">{t('auth.forgotHeading')}</AppText>
                <AppText tone="muted">{t('auth.forgotDescription')}</AppText>
              </View>
              <TextField
                ref={emailRef}
                label={t('auth.emailLabel')}
                autoFocus
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                value={email}
                error={emailError}
                returnKeyType="send"
                onChangeText={(text) => { setEmail(text); setEmailError(''); setMessage('') }}
                onSubmitEditing={() => send()}
              />
              {message ? <AuthMessage message={message} /> : null}
              <View style={styles.actions}>
                <Button label={t('auth.sendResetLink')} loading={isLoading} onPress={() => send()} />
                <View style={styles.lost}>
                  <AppText variant="caption" tone="muted" align="center">{t('auth.lostAccess')}</AppText>
                  <Button
                    label={t('auth.signInMobile')}
                    variant="text"
                    size="sm"
                    role="link"
                    onPress={() => navigation.navigate('Login', { tab: 'mobile' })}
                  />
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, padding: t.space.l, gap: t.space.m },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: t.size.touch },
  header: { gap: t.space.s, marginVertical: t.space.s },
  mail: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    marginTop: t.space.l,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: { gap: t.space.s, alignItems: 'center' },
  actions: { marginTop: 'auto', gap: t.space.sm, paddingTop: t.space.m },
  again: { alignSelf: 'center', minWidth: t.size.touch },
  lost: { alignItems: 'center', gap: t.space.xxs },
}))
