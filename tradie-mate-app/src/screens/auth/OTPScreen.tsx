import React, { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { TextField } from '../../components/ds/TextField'
import { useAuthStore } from '../../store/auth.store'
import { ApiError } from '../../services/apiService'
import { makeStyles } from '../../theme'
import { AuthMessage } from './AuthMessage'

const resendCooldown = 30

export const OTPScreen = ({ route, navigation }: any) => {
  const { phone, mode = 'signIn' } = route.params as { phone: string; mode?: 'signIn' | 'attachPhone' }
  const attach = mode === 'attachPhone'
  const { t } = useTranslation('common')
  const styles = useStyles()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [resendAt, setResendAt] = useState(() => Date.now() + resendCooldown * 1000)
  const [remaining, setRemaining] = useState(resendCooldown)
  const input = useRef<TextInput>(null)
  const inProgress = useRef(false)
  const { verifyOtp, sendOtp, isLoading } = useAuthStore()

  useEffect(() => {
    const updateRemaining = () => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setRemaining(seconds)
      return seconds
    }
    if (updateRemaining() === 0) return
    const interval = setInterval(() => {
      if (updateRemaining() === 0) clearInterval(interval)
    }, 1000)
    return () => clearInterval(interval)
  }, [resendAt])

  async function verify(value: string) {
    if (value.length !== 6 || inProgress.current) return
    inProgress.current = true
    setError('')
    try {
      const result = await verifyOtp(phone, value)
      // A verified number moves a new account on to its trade; TradeType comes first even if the API resumes later.
      if (attach || result.is_new_user) navigation.navigate('TradeType')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OTP_INVALID') {
        const exhausted = err.status === 429
        setError(t(exhausted ? 'auth.otpAttempts' : 'auth.otpInvalid'))
        setCode('')
        input.current?.focus()
      } else if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.otpPhoneExists'))
        setCode('')
      } else if (err instanceof ApiError && err.code === 'SECURE_STORAGE_UNAVAILABLE') {
        setError(err.message)
      } else {
        setError(t('auth.otpVerifyFailed'))
      }
    } finally {
      inProgress.current = false
    }
  }

  async function resend() {
    if (remaining > 0 || inProgress.current) return
    inProgress.current = true
    setStatus('')
    setError('')
    try {
      await sendOtp(phone)
      setResendAt(Date.now() + resendCooldown * 1000)
      setCode('')
      setStatus(t('auth.otpSent'))
      input.current?.focus()
    } catch (err) {
      const wait = err instanceof ApiError ? err.retryAfter : undefined
      if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.otpPhoneExists'))
      } else if (wait) {
        setResendAt(Date.now() + wait * 1000)
        setError(t('auth.otpWait', { count: wait }))
      } else {
        setError(t('auth.otpSendFailed'))
      }
    } finally {
      inProgress.current = false
    }
  }

  const displayPhone = phone.replace(/^\+614(\d{2})(\d{3})(\d{3})$/, '04$1 $2 $3')
  const resendLabel = t('auth.resend')

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Button
            label={t('auth.back')}
            variant="text"
            size="sm"
            style={styles.back}
            onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Login')}
          />
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">{t('auth.otpHeading')}</AppText>
            <AppText tone="muted">{t(attach ? 'auth.otpAttachDescription' : 'auth.otpDescription', { phone: displayPhone })}</AppText>
          </View>
          <TextField
            ref={input}
            label={t('auth.otpLabel')}
            autoFocus
            keyboardType="number-pad"
            autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
            textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : undefined}
            value={code}
            onChangeText={(text) => {
              const next = text.replace(/\D/g, '').slice(0, 6)
              setCode(next)
              setError('')
              if (next.length === 6) verify(next)
            }}
            onSubmitEditing={() => verify(code)}
          />
          {error ? <AuthMessage message={error} /> : null}
          {status ? <AuthMessage message={status} tone="muted" /> : null}
          <Button label={t('auth.verify')} disabled={code.length !== 6} loading={isLoading && code.length === 6} onPress={() => verify(code)} />
          {remaining > 0 ? (
            <AppText tone="muted">{t('auth.resendCountdown', { count: remaining })}</AppText>
          ) : <AuthMessage message={t('auth.resendAvailable')} tone="muted" />}
          <Button label={resendLabel} variant="secondary" disabled={remaining > 0 || isLoading} onPress={resend} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, padding: t.space.l, gap: t.space.m },
  header: { gap: t.space.s, marginBottom: t.space.m },
  back: { minWidth: t.size.touch },
}))
