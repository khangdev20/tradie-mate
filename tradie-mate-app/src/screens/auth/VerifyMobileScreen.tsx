import React, { useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { PhoneField } from '../../components/ds/TextField'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles } from '../../theme'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidMobile, normaliseMobileInput, toE164 } from './authForm'

/** Resumes email sign-up when onboarding is still PHONE_PENDING (ADR-0020 §2.2). */
export const VerifyMobileScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { sendOtp, isLoading, logout } = useAuthStore()
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const input = useRef<TextInput>(null)

  async function continueWithPhone() {
    const digits = normaliseMobileInput(phone)
    if (!isValidMobile(digits)) {
      setError(t('auth.mobileInvalid'))
      input.current?.focus()
      return
    }
    setError('')
    try {
      const number = toE164(digits)
      await sendOtp(number)
      navigation.navigate('OTP', { phone: number, mode: 'attachPhone' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.phoneExists'))
      } else if (err instanceof ApiError && err.code === 'RATE_LIMITED' && err.retryAfter) {
        setError(t('auth.otpWait', { count: err.retryAfter }))
      } else if (isOffline(err)) {
        setError(t('auth.offline'))
      } else {
        setError(t('auth.otpSendFailed'))
      }
      input.current?.focus()
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">{t('auth.verifyMobileHeading')}</AppText>
            <AppText tone="muted">{t('auth.verifyMobileDescription')}</AppText>
          </View>
          <PhoneField
            ref={input}
            label={t('auth.phoneLabel')}
            value={phone}
            onChangeText={(text) => {
              setPhone(normaliseMobileInput(text))
              setError('')
            }}
            onSubmitEditing={() => void continueWithPhone()}
            autoFocus
          />
          {error ? <AuthMessage message={error} /> : null}
          <Button label={t('auth.textMeCode')} loading={isLoading} onPress={() => void continueWithPhone()} />
          <Button
            label={t('auth.useAnotherAccount')}
            variant="text"
            onPress={async () => {
              await logout()
              navigation.navigate('Login')
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { flexGrow: 1, padding: theme.space.l, gap: theme.space.m },
  header: { gap: theme.space.s, marginBottom: theme.space.m },
}))
