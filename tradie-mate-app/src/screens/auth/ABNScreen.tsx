import React, { useState, useEffect } from 'react'
import {
  View,
  SafeAreaView,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
  TouchableOpacity,
  Modal,
  useWindowDimensions,
  AccessibilityInfo,
} from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { AppText, Button, Icon, TextField, makeStyles, useTheme } from '@tradiemate/ui-native'
import { validateABN } from '../../utils/abn'
import { useAuthStore } from '../../store/auth.store'
import api, { ApiError } from '../../services/apiService'

function formatAbn(numbersOnly: string) {
  let formatted = ''
  if (numbersOnly.length > 0) formatted += numbersOnly.substring(0, 2)
  if (numbersOnly.length > 2) formatted += ' ' + numbersOnly.substring(2, 5)
  if (numbersOnly.length > 5) formatted += ' ' + numbersOnly.substring(5, 8)
  if (numbersOnly.length > 8) formatted += ' ' + numbersOnly.substring(8, 11)
  return formatted
}

export function ABNScreen({ route, navigation }: any) {
  const { tradeType } = route.params || { tradeType: 'OTHER' }
  const { submitOnboardingProfile, isLoading, firstName: sessionFirstName } = useAuthStore()
  const { height: windowHeight } = useWindowDimensions()
  const { colors } = useTheme()
  const styles = useStyles()
  // Bound the sheet with a real pixel maxHeight — percentage maxHeight + flex:1
  // ScrollView inside RN Modal collapses body copy and footer buttons to hairlines.
  const modalMaxHeight = Math.round(windowHeight * 0.8)
  const modalBodyMaxHeight = Math.max(160, modalMaxHeight - 180)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [abn, setAbn] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [hasPublicLiability, setHasPublicLiability] = useState(false)
  /** Hard block (bad checksum). Soft ABR issues use abnWarning and do not disable submit. */
  const [abnError, setAbnError] = useState<string | undefined>(undefined)
  const [abnWarning, setAbnWarning] = useState<string | undefined>(undefined)
  const [isValidatingAbn, setIsValidatingAbn] = useState(false)

  // Legal Consents
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
  const [activeModal, setActiveModal] = useState<'terms' | 'privacy' | 'disclaimer' | null>(null)

  useEffect(() => {
    // /tradies/me is not a real route — prefill from onboarding status (+ session name).
    async function prefill() {
      try {
        if (sessionFirstName) setFirstName((current) => current || sessionFirstName)
        const status: any = await api.get('/onboarding/status').catch(() => null)
        const payload = status?.data ?? status
        const tradie = payload?.tradie
        if (tradie) {
          if (tradie.first_name) setFirstName(tradie.first_name)
          if (tradie.last_name) setLastName(tradie.last_name)
          if (tradie.business_name) setBusinessName(tradie.business_name)
        }
      } catch (err) {
        console.warn('Prefill error:', err)
      }
    }
    prefill()
  }, [sessionFirstName])

  const handleABNChange = async (text: string) => {
    const numbersOnly = text.replace(/\D/g, '').slice(0, 11)
    setAbn(formatAbn(numbersOnly))
    setAbnWarning(undefined)

    if (numbersOnly.length !== 11) {
      setAbnError(undefined)
      return
    }

    if (!validateABN(numbersOnly)) {
      setAbnError("This ABN doesn't look right. Check the 11 digits.")
      return
    }
    setAbnError(undefined)

    // Lookup is best-effort: ABNs that pass the weighted mod-89 checksum stay submittable if ABR is down.
    setIsValidatingAbn(true)
    try {
      const response = await api.post('/onboarding/abn/validate', { abn: numbersOnly }) as any
      const res = response?.data ?? response
      if (res?.valid && res?.entity_name) {
        setBusinessName(res.entity_name)
        setAbnWarning(undefined)
      } else {
        setAbnWarning('ABN not found in the register. Enter the business name manually to continue.')
      }
    } catch (err: unknown) {
      const message = err instanceof ApiError || err instanceof Error ? err.message : 'Verification failed'
      if (/unavailable|503|ABR/i.test(message)) {
        setAbnWarning('ABR is offline. Enter the business name manually to continue.')
      } else {
        setAbnWarning(`${message}. Enter the business name manually to continue.`)
      }
    } finally {
      setIsValidatingAbn(false)
    }
  }

  const handleRegister = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      Alert.alert('Details Required', 'Please enter your first and last name.')
      return
    }

    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.')
      return
    }

    if (!phone.trim()) {
      Alert.alert('Phone Required', 'Please enter your mobile phone number.')
      return
    }

    const cleanAbn = abn.replace(/\s/g, '')
    if (cleanAbn.length !== 11 || !validateABN(cleanAbn)) {
      Alert.alert('Invalid ABN', 'Please provide a valid 11-digit Australian Business Number.')
      return
    }

    if (!businessName.trim()) {
      Alert.alert('Business Name Required', 'Please enter your business name.')
      return
    }

    if (!termsAccepted || !privacyAccepted || !disclaimerAccepted) {
      Alert.alert('Consents Required', 'Open each Legal Agreement and tap I Accept to continue.')
      return
    }

    try {
      await submitOnboardingProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        trade_type: tradeType,
        business_name: businessName.trim(),
        abn: cleanAbn,
        has_public_liability: hasPublicLiability,
      })
      // Auth store state is updated, which triggers RootNavigator rerouting
      // (or navigates to DocumentUpload via AuthNavigator)
    } catch (err: any) {
      Alert.alert('Profile Activation Failed', err.message || 'Failed to complete profile registration.')
    }
  }

  const cleanAbn = abn.replace(/\s/g, '')
  const cleanAbnLength = cleanAbn.length
  const isAbnValid = cleanAbnLength === 11 && validateABN(cleanAbn) && !abnError
  const consentsAccepted = termsAccepted && privacyAccepted && disclaimerAccepted

  // Field border state (ADR-0034-A1): error on bad checksum, success once valid,
  // warning while the field is incomplete. Colour is always paired with the text below.
  const abnStatus: 'default' | 'success' | 'warning' | 'error' = abnError
    ? 'error'
    : isAbnValid
      ? 'success'
      : cleanAbnLength > 0
        ? 'warning'
        : 'default'
  // Success needs paired words so the green border is never colour-alone. This is the
  // only state with no existing text below; the others reuse abnError / abnWarning.
  const abnSuccessHint = isAbnValid && !abnWarning ? 'ABN looks valid.' : undefined
  // Text the field renders below itself, so every non-default status colour is paired
  // with words inside the component (never colour-alone). Warning reuses abnWarning.
  const abnFieldHint = abnWarning ?? abnSuccessHint

  // Announce the ABN result politely when it settles, without changing any visible copy.
  const abnResult = abnError ?? abnWarning ?? (isAbnValid ? abnSuccessHint : undefined)
  useEffect(() => {
    if (abnResult && !isValidatingAbn) {
      AccessibilityInfo.announceForAccessibility(abnResult)
    }
  }, [abnResult, isValidatingAbn])

  const missingRequirements = [
    !firstName.trim() && 'First name',
    !lastName.trim() && 'Last name',
    !email.includes('@') && 'Email',
    !phone.trim() && 'Mobile number',
    !isAbnValid && 'Valid ABN',
    !businessName.trim() && 'Business name',
    !consentsAccepted && 'Accept Terms, Privacy, and Disclaimer',
  ].filter(Boolean) as string[]

  const isFormValid = missingRequirements.length === 0

  const handleBack = () => {
    if (navigation && navigation.canGoBack()) {
      navigation.goBack()
    } else if (navigation) {
      navigation.navigate('TradeType')
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Icon name="arrowLeft" size={24} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.header}>
            <AppText variant="title">Activate Profile</AppText>
            <AppText variant="body" tone="muted" style={styles.subtitle}>Enter your business details to complete setup</AppText>
          </View>

          <View style={styles.form}>
            <View style={styles.row}>
              <View style={styles.rowFieldLeft}>
                <TextField
                  label="First Name"
                  placeholder="e.g. John"
                  value={firstName}
                  onChangeText={setFirstName}
                  autoCapitalize="words"
                />
              </View>
              <View style={styles.rowFieldRight}>
                <TextField
                  label="Last Name"
                  placeholder="e.g. Smith"
                  value={lastName}
                  onChangeText={setLastName}
                  autoCapitalize="words"
                />
              </View>
            </View>

            <TextField
              label="Email Address"
              placeholder="e.g. john@smith.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <TextField
              label="Mobile Number"
              placeholder="e.g. +61412345678"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
            />

            <TextField
              label="ABN (Australian Business Number)"
              placeholder="12 345 678 901"
              value={abn}
              onChangeText={handleABNChange}
              keyboardType="numeric"
              maxLength={14}
              status={abnStatus}
              error={abnError}
              hint={abnFieldHint}
            />
            {isValidatingAbn && (
              <AppText variant="micro" tone="muted" style={styles.abnHint} accessibilityRole="text">Checking ABN with the business register…</AppText>
            )}

            <TextField
              label="Business/Entity Name"
              placeholder="e.g. John Smith Plumbing"
              value={businessName}
              onChangeText={setBusinessName}
              autoCapitalize="words"
              editable={!isValidatingAbn}
            />

            <View style={styles.switchContainer}>
              <View style={styles.switchBody}>
                <AppText variant="label" weight="500">Public Liability Insurance</AppText>
                <AppText variant="micro" tone="muted" style={styles.switchSubtitle}>Do you hold current public liability insurance?</AppText>
              </View>
              <Switch
                value={hasPublicLiability}
                onValueChange={setHasPublicLiability}
                trackColor={{ false: colors.track, true: colors.accent }}
                thumbColor={colors.knob}
              />
            </View>

            <View style={styles.infoBox}>
              <AppText variant="micro" tone="accent" style={styles.infoText}>
                We verify details directly with the Australian Business Register (ABR) to activate client invoicing and payments.
              </AppText>
            </View>

            {/* Legal Consents — open each sheet and tap I Accept (checkbox alone does not count). */}
            <View style={styles.consentSection}>
              <AppText variant="label" weight="500" style={styles.consentHeader}>Legal Agreements</AppText>
              <AppText variant="micro" tone="muted" style={styles.consentHint}>Open each document and tap I Accept.</AppText>
              
              <TouchableOpacity
                style={styles.consentRow}
                onPress={() => setActiveModal('terms')}
                accessibilityRole="button"
                accessibilityState={{ checked: termsAccepted }}
                accessibilityLabel="Terms of Service"
              >
                <MaterialCommunityIcons 
                  name={termsAccepted ? "checkbox-marked" : "checkbox-blank-outline"} 
                  size={24} 
                  color={termsAccepted ? colors.accent : colors.textMuted} 
                />
                <AppText variant="label" style={styles.consentText}>I accept the <AppText variant="label" tone="accent" weight="500">Terms of Service</AppText></AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.consentRow}
                onPress={() => setActiveModal('privacy')}
                accessibilityRole="button"
                accessibilityState={{ checked: privacyAccepted }}
                accessibilityLabel="Privacy Policy"
              >
                <MaterialCommunityIcons 
                  name={privacyAccepted ? "checkbox-marked" : "checkbox-blank-outline"} 
                  size={24} 
                  color={privacyAccepted ? colors.accent : colors.textMuted} 
                />
                <AppText variant="label" style={styles.consentText}>I agree to the <AppText variant="label" tone="accent" weight="500">Privacy Policy</AppText></AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.consentRow}
                onPress={() => setActiveModal('disclaimer')}
                accessibilityRole="button"
                accessibilityState={{ checked: disclaimerAccepted }}
                accessibilityLabel="Identity and License Verification Disclaimer"
              >
                <MaterialCommunityIcons 
                  name={disclaimerAccepted ? "checkbox-marked" : "checkbox-blank-outline"} 
                  size={24} 
                  color={disclaimerAccepted ? colors.accent : colors.textMuted} 
                />
                <AppText variant="label" style={styles.consentText}>I consent to the <AppText variant="label" tone="accent" weight="500">Identity & License Verification Disclaimer</AppText></AppText>
              </TouchableOpacity>
            </View>

            {missingRequirements.length > 0 && (
              <AppText variant="micro" tone="muted" style={styles.missingHint} accessibilityLiveRegion="polite">
                Still needed: {missingRequirements.join(', ')}
              </AppText>
            )}

            <Button
              label="Activate Profile"
              onPress={handleRegister}
              variant="primary"
              size="lg"
              fullWidth
              loading={isLoading}
              disabled={!isFormValid || isLoading}
              style={styles.button}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={activeModal !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxHeight: modalMaxHeight }]} accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <AppText variant="title" style={styles.modalTitle} accessibilityRole="header">
                {activeModal === 'terms' && 'Terms of Service'}
                {activeModal === 'privacy' && 'Privacy Policy'}
                {activeModal === 'disclaimer' && 'Verification Disclaimer'}
              </AppText>
              <TouchableOpacity
                onPress={() => setActiveModal(null)}
                style={styles.modalCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Icon name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: modalBodyMaxHeight }}
              contentContainerStyle={styles.modalScrollContent}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
              {activeModal === 'terms' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Welcome to TradieMate</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    These Terms of Service govern your use of the TradieMate mobile application and services. By accessing or using our platform, you agree to comply with and be bound by these terms.
                  </AppText>
                  
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. Scope of Services</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    TradieMate provides a platform designed specifically for tradespeople ("tradies") to manage invoices, organize jobs, track quotes, and receive customer payments.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. ABN & Identity Verification</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    To maintain a secure platform, all users must supply a valid Australian Business Number (ABN). We verify ABNs directly with the Australian Business Register (ABR).
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. User Account Security</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You are responsible for keeping your credentials secure and confidential. Any activity under your account is your responsibility.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Invoice & Payment Terms</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Customer invoicing and card processing is integrated with Stripe. All transactions are subject to Stripe's Services Agreement. TradieMate does not hold client credit card details.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>5. Acceptable Conduct</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You agree to provide accurate, honest descriptions of services, invoices, and prices. Misleading, fraudulent, or illegal practices are strictly prohibited.
                  </AppText>
                </>
              )}

              {activeModal === 'privacy' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Commitment to Privacy</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    At TradieMate, we protect your personal and business data. This Privacy Policy describes what information we collect, how it is used, and who we share it with.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. Information We Collect</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We collect information you provide directly to us, including your name, email address, mobile phone number, ABN, trading name, and uploaded verification documents.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. How We Use Data</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Your details are used to set up your profile, authenticate your identity, sync invoicing capabilities, prevent fraud, and run our customer support.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. Data Security & Storage</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Your credentials and personal data are transmitted and stored securely with industry-standard encryption protocols.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Third-Party Disclosures</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We share data with Stripe for credit card payments and the Australian Government's ABR database for ABN verification. We do not sell your personal information to third parties.
                  </AppText>
                </>
              )}

              {activeModal === 'disclaimer' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Verification Overview</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    TradieMate operates a verified trades network to build trust with homeowners and clients. We require identity and license validation for account activation.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. ABN Lookup Consent</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    By checking this consent box, you authorize TradieMate to query official public government registries (such as the ABR) using the ABN you provided.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. Government Registers</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We verify business registration, entity type, active GST status, and public liability details directly from public databases.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. Account Activation Disclaimer</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    While we make every effort to verify credentials, users are solely responsible for keeping their details up-to-date. Verification status may be revoked if details become invalid.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Accuracy of Provided Documents</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You certify that any qualification certificates, licenses, or insurance certificates you submit are genuine and valid.
                  </AppText>
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <View style={styles.modalFooterAction}>
                <Button
                  label="Decline"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onPress={() => {
                    if (activeModal === 'terms') setTermsAccepted(false)
                    else if (activeModal === 'privacy') setPrivacyAccepted(false)
                    else if (activeModal === 'disclaimer') setDisclaimerAccepted(false)
                    setActiveModal(null)
                  }}
                />
              </View>
              <View style={styles.modalFooterAction}>
                <Button
                  label="I Accept"
                  variant="primary"
                  size="sm"
                  fullWidth
                  onPress={() => {
                    if (activeModal === 'terms') setTermsAccepted(true)
                    else if (activeModal === 'privacy') setPrivacyAccepted(true)
                    else if (activeModal === 'disclaimer') setDisclaimerAccepted(true)
                    setActiveModal(null)
                  }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  scrollContent: {
    padding: t.space.l,
  },
  header: {
    marginTop: t.space.l,
    marginBottom: t.space.xl,
  },
  subtitle: {
    marginTop: t.space.sm,
  },
  form: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
  },
  rowFieldLeft: {
    flex: 1,
    marginRight: t.space.sm,
  },
  rowFieldRight: {
    flex: 1,
    marginLeft: t.space.sm,
  },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
    padding: t.space.m,
    marginVertical: t.space.sm,
  },
  switchBody: {
    flex: 1,
  },
  switchSubtitle: {
    marginTop: 2,
  },
  infoBox: {
    backgroundColor: t.colors.ctaTint,
    borderWidth: 1,
    borderColor: t.colors.ctaTint,
    borderRadius: t.radius.control,
    padding: t.space.m,
    marginVertical: t.space.m,
  },
  infoText: {
    lineHeight: 18,
    color: t.colors.ctaTintText,
  },
  abnHint: {
    marginTop: -t.space.xs,
    marginBottom: t.space.sm,
  },
  consentSection: {
    marginVertical: t.space.m,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.m,
  },
  consentHeader: {
    marginBottom: t.space.xs,
  },
  consentHint: {
    marginBottom: t.space.sm,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: t.space.xs,
    marginBottom: t.space.xs,
    minHeight: 44, // Touch target guideline
  },
  consentText: {
    flex: 1,
    marginLeft: t.space.m,
  },
  missingHint: {
    marginTop: t.space.sm,
    lineHeight: 18,
  },
  button: {
    marginTop: t.space.m,
    marginBottom: t.space.xl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: t.space.l,
  },
  modalContainer: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.panel,
    width: '100%',
    padding: t.space.l,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
    paddingBottom: t.space.m,
    marginBottom: t.space.m,
  },
  modalTitle: {
    flex: 1,
    flexShrink: 1,
    paddingRight: t.space.sm,
  },
  modalCloseButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollContent: {
    paddingRight: t.space.xs,
    paddingBottom: t.space.sm,
  },
  modalSectionTitle: {
    marginTop: t.space.m,
    marginBottom: t.space.xs,
  },
  modalText: {
    marginBottom: t.space.sm,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: t.space.sm,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.m,
    marginTop: t.space.m,
  },
  modalFooterAction: {
    flex: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    marginBottom: t.space.xs,
  },
}))
