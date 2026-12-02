import React, { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { Button } from '../../components/ds/Button'
import { IconButton } from '../../components/ds/IconButton'
import { PhoneField, TextField } from '../../components/ds/TextField'
import { AppConfig } from '../../constants/config'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles } from '../../theme'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidEmail, isValidMobile, normaliseMobileInput, toE164, waitMinutes } from './authForm'
import { PasswordLevel, isPasswordLevel } from './PasswordLevel'

type Step = 1 | 2 | 3
const STEPS = 3

export const RegisterScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const { registerWithEmail, sendOtp, isLoading } = useAuthStore()
  const [step, setStep] = useState<Step>(1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string; password?: string }>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  // Once the account exists (step 3 done), going back and forward again only sends a code; it never registers twice.
  const registered = useRef(false)
  const nameRef = useRef<TextInput>(null)
  const emailRef = useRef<TextInput>(null)
  const phoneRef = useRef<TextInput>(null)
  const passwordRef = useRef<TextInput>(null)

  const goBackToSignIn = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack()
    else navigation.navigate('Login')
  }, [navigation])

  const goToStep = useCallback((next: Step, focus?: React.RefObject<TextInput | null>) => {
    setStep(next)
    setMessage('')
    if (focus) requestAnimationFrame(() => focus.current?.focus())
  }, [])

  const back = useCallback(() => {
    if (step === 1) goBackToSignIn()
    else {
      setErrors({})
      goToStep((step - 1) as Step)
    }
  }, [step, goBackToSignIn, goToStep])

  // Back goes up one step without losing the entries: hardware back and the iOS swipe both follow it.
  useEffect(() => {
    navigation.setOptions?.({ gestureEnabled: step === 1 })
    if (step === 1) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back()
      return true
    })
    return () => subscription.remove()
  }, [step, back, navigation])

  const failedOnServer = (err: unknown) => {
    if (err instanceof ApiError && err.code === 'EMAIL_EXISTS') {
      setErrors({ email: t('auth.emailExists') })
      goToStep(1, emailRef)
    } else if (err instanceof ApiError && (err.code === 'PHONE_EXISTS' || err.code === 'INVALID_PHONE_NUMBER')) {
      setErrors({ phone: t(err.code === 'PHONE_EXISTS' ? 'auth.phoneExists' : 'auth.mobileInvalid') })
      goToStep(2, phoneRef)
    } else if (err instanceof ApiError && err.code === 'WEAK_PASSWORD') {
      setErrors({ password: t('auth.weakPassword') })
      passwordRef.current?.focus()
    } else if (isOffline(err)) {
      setMessage(t('auth.offline'))
    } else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
      setMessage(err.retryAfter ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) }) : t('auth.rateLimited'))
    } else if (registered.current) {
      setMessage(t('auth.otpSendFailed'))
    } else {
      setMessage(t('auth.registerFailed'))
    }
  }

  const next = async () => {
    if (pending || isLoading) return
    setErrors({})
    setMessage('')
    if (step === 1) {
      if (!name.trim()) {
        setErrors({ name: t('auth.nameInvalid') })
        nameRef.current?.focus()
      } else if (!isValidEmail(email)) {
        setErrors({ email: t('auth.emailInvalid') })
        emailRef.current?.focus()
      } else goToStep(2, phoneRef)
      return
    }
    if (step === 2) {
      if (!isValidMobile(phone)) {
        setErrors({ phone: t('auth.mobileInvalid') })
        phoneRef.current?.focus()
      } else goToStep(3, passwordRef)
      return
    }
    if (!isPasswordLevel(password, email)) {
      setErrors({ password: t('auth.passwordRulesIncomplete') })
      passwordRef.current?.focus()
      return
    }
    setPending(true)
    try {
      const number = toE164(phone)
      if (!registered.current) {
        await registerWithEmail({ name: name.trim(), email: email.trim(), phone: number, password })
        registered.current = true
      }
      // The session now exists, so this asks the API to attach the number instead of signing in.
      await sendOtp(number)
      navigation.navigate('OTP', { phone: number, mode: 'attachPhone' })
    } catch (err) {
      failedOnServer(err)
    } finally {
      setPending(false)
    }
  }

  const openLegal = (page: 'terms' | 'privacy') => {
    Linking.openURL(`${AppConfig.webUrl}/${page}`).catch(() => {})
  }

  const heading = [t('auth.setupHeading'), t('auth.mobileHeading'), t('auth.passwordHeading')][step - 1]
  const description = [t('auth.setupDescription'), t('auth.mobileDescription'), t('auth.passwordDescription')][step - 1]
  const last = step === STEPS

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <IconButton icon="chevronLeft" appearance="soft" accessibilityLabel={t('auth.back')} onPress={back} />
            <AppText variant="label" tone="muted">{t('auth.stepOf', { current: step, total: STEPS })}</AppText>
          </View>
          <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[1, 2, 3].map((n) => <View key={n} style={[styles.bar, n <= step && styles.barOn]} />)}
          </View>

          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">{heading}</AppText>
            <AppText tone="muted">{description}</AppText>
          </View>

          {step === 1 ? (
            <View style={styles.form}>
              <TextField
                ref={nameRef}
                label={t('auth.nameLabel')}
                autoFocus
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                value={name}
                error={errors.name}
                returnKeyType="next"
                onChangeText={(text) => { setName(text); setErrors((e) => ({ ...e, name: undefined })) }}
                onSubmitEditing={() => emailRef.current?.focus()}
              />
              <TextField
                ref={emailRef}
                label={t('auth.emailLabel')}
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                value={email}
                error={errors.email}
                returnKeyType="next"
                onChangeText={(text) => { setEmail(text); setErrors((e) => ({ ...e, email: undefined })) }}
                onSubmitEditing={next}
              />
            </View>
          ) : null}

          {step === 2 ? (
            <PhoneField
              ref={phoneRef}
              label={t('auth.phoneLabel')}
              accessibilityLabel={t('auth.phoneAccessibleLabel')}
              placeholder="412 345 678"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              value={phone}
              error={errors.phone}
              returnKeyType="next"
              onChangeText={(text) => { setPhone(normaliseMobileInput(text)); setErrors({}) }}
              onSubmitEditing={next}
            />
          ) : null}

          {last ? (
            <View style={styles.form}>
              <TextField
                ref={passwordRef}
                label={t('auth.passwordLabel')}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                value={password}
                error={errors.password}
                returnKeyType="go"
                onChangeText={(text) => { setPassword(text); setErrors({}) }}
                onSubmitEditing={next}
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
              <PasswordLevel password={password} email={email} />
            </View>
          ) : null}

          {message ? <AuthMessage message={message} /> : null}

          <View style={styles.actions}>
            <Button
              label={last ? t('auth.createAccount') : t('auth.continue')}
              loading={pending}
              onPress={next}
            />
            {last ? (
              <View style={styles.legal}>
                <AppText variant="caption" tone="muted" align="center">{t('auth.registerTerms')}</AppText>
                <View style={styles.legalLinks}>
                  <Button label={t('auth.terms')} variant="text" size="sm" role="link" onPress={() => openLegal('terms')} />
                  <Button label={t('auth.privacy')} variant="text" size="sm" role="link" onPress={() => openLegal('privacy')} />
                </View>
              </View>
            ) : (
              <View style={styles.legalLinks}>
                <AppText variant="label" tone="muted">{t('auth.haveAccount')}</AppText>
                <Button label={t('auth.signIn')} variant="text" size="sm" role="link" onPress={goBackToSignIn} />
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, padding: t.space.l, gap: t.space.m },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: t.size.touch },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: t.colors.hairline },
  barOn: { backgroundColor: t.colors.text },
  header: { gap: t.space.s, marginVertical: t.space.s },
  form: { gap: t.space.m },
  reveal: { minWidth: t.size.touch, minHeight: t.size.touch, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: 'auto', gap: t.space.sm, paddingTop: t.space.m },
  legal: { gap: t.space.xs, alignItems: 'center' },
  legalLinks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.m },
}))
