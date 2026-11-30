import React, { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { TextField } from '../../components/ds/TextField'
import { useAuthStore } from '../../store/auth.store'
import { ApiError } from '../../services/apiService'
import { makeStyles } from '../../theme'
import { AuthMessage } from './AuthMessage'

export const PhoneScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const { sendOtp, isLoading } = useAuthStore()

  const isValid = /^4[0-9]{8}$/.test(phone)

  async function handleGetCode() {
    if (!isValid || isLoading) return
    setMessage('')
    const normalized = `+61${phone}`
    try {
      await sendOtp(normalized)
      navigation.navigate('OTP', { phone: normalized })
    } catch (error) {
      const wait = error instanceof ApiError ? error.retryAfter : undefined
      setMessage(wait ? t('auth.otpWait', { count: wait }) : t('auth.otpSendFailed'))
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">{t('auth.phoneHeading')}</AppText>
            <AppText tone="muted">{t('auth.phoneDescription')}</AppText>
          </View>
          <TextField
            label={t('auth.phoneLabel')}
            accessibilityLabel={t('auth.phoneAccessibleLabel')}
            prefix={<AppText style={styles.prefix} accessibilityElementsHidden importantForAccessibility="no">+61</AppText>}
            placeholder="412 345 678"
            keyboardType="phone-pad"
            autoComplete="tel-national"
            value={phone}
            onChangeText={(text) => {
              setPhone(text.replace(/\D/g, '').replace(/^(?:614|04)/, '4').slice(0, 9))
              setMessage('')
            }}
            onSubmitEditing={handleGetCode}
          />
          {message ? <AuthMessage message={message} /> : null}
          <Button label={t('auth.getCode')} disabled={!isValid} loading={isLoading} onPress={handleGetCode} />
          <AppText variant="caption" tone="muted">{t('auth.privacyNotice')}</AppText>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: t.space.l, gap: t.space.m },
  header: { gap: t.space.s, marginBottom: t.space.m },
  prefix: { alignSelf: 'center' },
}))
