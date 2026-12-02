import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
  TouchableOpacity,
  Modal,
  useWindowDimensions,
} from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { Colors } from '../../constants/colors'
import { Typography } from '../../constants/typography'
import { Spacing, Radius } from '../../constants/spacing'
import { Button } from '../../components/ds/Button'
import { FormField } from '../../components/ui/FormField'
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
      setAbnError('Invalid ABN format (Luhn check failed)')
      return
    }
    setAbnError(undefined)

    // Lookup is best-effort: Luhn-valid ABNs stay submittable if ABR is down.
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

  // Determine ABN input borders
  let abnBorderColor: string = Colors.borderStrong
  if (cleanAbnLength === 11) {
    abnBorderColor = abnError ? Colors.danger : abnWarning ? Colors.warning : Colors.success
  }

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
          <TouchableOpacity style={styles.backButton} onPress={handleBack}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.textPrimary} />
          </TouchableOpacity>

          <View style={styles.header}>
            <Text style={styles.title}>Activate Profile</Text>
            <Text style={styles.subtitle}>Enter your business details to complete setup</Text>
          </View>

          <View style={styles.form}>
            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: Spacing.sm }}>
                <FormField
                  label="First Name"
                  placeholder="e.g. John"
                  value={firstName}
                  onChangeText={setFirstName}
                  autoCapitalize="words"
                />
              </View>
              <View style={{ flex: 1, marginLeft: Spacing.sm }}>
                <FormField
                  label="Last Name"
                  placeholder="e.g. Smith"
                  value={lastName}
                  onChangeText={setLastName}
                  autoCapitalize="words"
                />
              </View>
            </View>

            <FormField
              label="Email Address"
              placeholder="e.g. john@smith.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <FormField
              label="Mobile Number"
              placeholder="e.g. +61412345678"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
            />

            <FormField
              label="ABN (Australian Business Number)"
              placeholder="12 345 678 901"
              value={abn}
              onChangeText={handleABNChange}
              keyboardType="numeric"
              maxLength={14}
              error={abnError}
              style={{ borderColor: abnBorderColor, borderWidth: cleanAbnLength === 11 ? 1 : 0.5 }}
            />
            {!!abnWarning && !abnError && (
              <Text style={styles.abnWarning} accessibilityRole="text">{abnWarning}</Text>
            )}
            {isValidatingAbn && (
              <Text style={styles.abnHint} accessibilityRole="text">Checking ABN with the business register…</Text>
            )}

            <FormField
              label="Business/Entity Name"
              placeholder="e.g. John Smith Plumbing"
              value={businessName}
              onChangeText={setBusinessName}
              autoCapitalize="words"
              editable={!isValidatingAbn}
            />

            <View style={styles.switchContainer}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Public Liability Insurance</Text>
                <Text style={styles.switchSubtitle}>Do you hold current public liability insurance?</Text>
              </View>
              <Switch
                value={hasPublicLiability}
                onValueChange={setHasPublicLiability}
                trackColor={{ false: Colors.borderStrong, true: Colors.ctaLight }}
                thumbColor={hasPublicLiability ? Colors.cta : Colors.borderStrong}
              />
            </View>

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                We verify details directly with the Australian Business Register (ABR) to activate client invoicing and payments.
              </Text>
            </View>

            {/* Legal Consents — open each sheet and tap I Accept (checkbox alone does not count). */}
            <View style={styles.consentSection}>
              <Text style={styles.consentHeader}>Legal Agreements</Text>
              <Text style={styles.consentHint}>Open each document and tap I Accept.</Text>
              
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
                  color={termsAccepted ? Colors.cta : Colors.textMuted} 
                />
                <Text style={styles.consentText}>I accept the <Text style={styles.linkText}>Terms of Service</Text></Text>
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
                  color={privacyAccepted ? Colors.cta : Colors.textMuted} 
                />
                <Text style={styles.consentText}>I agree to the <Text style={styles.linkText}>Privacy Policy</Text></Text>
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
                  color={disclaimerAccepted ? Colors.cta : Colors.textMuted} 
                />
                <Text style={styles.consentText}>I consent to the <Text style={styles.linkText}>Identity & License Verification Disclaimer</Text></Text>
              </TouchableOpacity>
            </View>

            {missingRequirements.length > 0 && (
              <Text style={styles.missingHint} accessibilityLiveRegion="polite">
                Still needed: {missingRequirements.join(', ')}
              </Text>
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
              <Text style={styles.modalTitle} accessibilityRole="header">
                {activeModal === 'terms' && 'Terms of Service'}
                {activeModal === 'privacy' && 'Privacy Policy'}
                {activeModal === 'disclaimer' && 'Verification Disclaimer'}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveModal(null)}
                style={styles.modalCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <MaterialCommunityIcons name="close" size={24} color={Colors.textPrimary} />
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
                  <Text style={styles.modalSectionTitle}>Welcome to TradieMate</Text>
                  <Text style={styles.modalText}>
                    These Terms of Service govern your use of the TradieMate mobile application and services. By accessing or using our platform, you agree to comply with and be bound by these terms.
                  </Text>
                  
                  <Text style={styles.modalSectionTitle}>1. Scope of Services</Text>
                  <Text style={styles.modalText}>
                    TradieMate provides a platform designed specifically for tradespeople ("tradies") to manage invoices, organize jobs, track quotes, and receive customer payments.
                  </Text>

                  <Text style={styles.modalSectionTitle}>2. ABN & Identity Verification</Text>
                  <Text style={styles.modalText}>
                    To maintain a secure platform, all users must supply a valid Australian Business Number (ABN). We verify ABNs directly with the Australian Business Register (ABR).
                  </Text>

                  <Text style={styles.modalSectionTitle}>3. User Account Security</Text>
                  <Text style={styles.modalText}>
                    You are responsible for keeping your credentials secure and confidential. Any activity under your account is your responsibility.
                  </Text>

                  <Text style={styles.modalSectionTitle}>4. Invoice & Payment Terms</Text>
                  <Text style={styles.modalText}>
                    Customer invoicing and card processing is integrated with Stripe. All transactions are subject to Stripe's Services Agreement. TradieMate does not hold client credit card details.
                  </Text>

                  <Text style={styles.modalSectionTitle}>5. Acceptable Conduct</Text>
                  <Text style={styles.modalText}>
                    You agree to provide accurate, honest descriptions of services, invoices, and prices. Misleading, fraudulent, or illegal practices are strictly prohibited.
                  </Text>
                </>
              )}

              {activeModal === 'privacy' && (
                <>
                  <Text style={styles.modalSectionTitle}>Commitment to Privacy</Text>
                  <Text style={styles.modalText}>
                    At TradieMate, we protect your personal and business data. This Privacy Policy describes what information we collect, how it is used, and who we share it with.
                  </Text>

                  <Text style={styles.modalSectionTitle}>1. Information We Collect</Text>
                  <Text style={styles.modalText}>
                    We collect information you provide directly to us, including your name, email address, mobile phone number, ABN, trading name, and uploaded verification documents.
                  </Text>

                  <Text style={styles.modalSectionTitle}>2. How We Use Data</Text>
                  <Text style={styles.modalText}>
                    Your details are used to set up your profile, authenticate your identity, sync invoicing capabilities, prevent fraud, and run our customer support.
                  </Text>

                  <Text style={styles.modalSectionTitle}>3. Data Security & Storage</Text>
                  <Text style={styles.modalText}>
                    Your credentials and personal data are transmitted and stored securely with industry-standard encryption protocols.
                  </Text>

                  <Text style={styles.modalSectionTitle}>4. Third-Party Disclosures</Text>
                  <Text style={styles.modalText}>
                    We share data with Stripe for credit card payments and the Australian Government's ABR database for ABN verification. We do not sell your personal information to third parties.
                  </Text>
                </>
              )}

              {activeModal === 'disclaimer' && (
                <>
                  <Text style={styles.modalSectionTitle}>Verification Overview</Text>
                  <Text style={styles.modalText}>
                    TradieMate operates a verified trades network to build trust with homeowners and clients. We require identity and license validation for account activation.
                  </Text>

                  <Text style={styles.modalSectionTitle}>1. ABN Lookup Consent</Text>
                  <Text style={styles.modalText}>
                    By checking this consent box, you authorize TradieMate to query official public government registries (such as the ABR) using the ABN you provided.
                  </Text>

                  <Text style={styles.modalSectionTitle}>2. Government Registers</Text>
                  <Text style={styles.modalText}>
                    We verify business registration, entity type, active GST status, and public liability details directly from public databases.
                  </Text>

                  <Text style={styles.modalSectionTitle}>3. Account Activation Disclaimer</Text>
                  <Text style={styles.modalText}>
                    While we make every effort to verify credentials, users are solely responsible for keeping their details up-to-date. Verification status may be revoked if details become invalid.
                  </Text>

                  <Text style={styles.modalSectionTitle}>4. Accuracy of Provided Documents</Text>
                  <Text style={styles.modalText}>
                    You certify that any qualification certificates, licenses, or insurance certificates you submit are genuine and valid.
                  </Text>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  header: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: Typography.sizes.title,
    fontWeight: Typography.weights.medium,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
  },
  subtitle: {
    fontSize: Typography.sizes.body,
    color: Colors.textMuted,
    fontFamily: Typography.fontFamily,
    marginTop: Spacing.sm,
  },
  form: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
  },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.elevated,
    borderWidth: 0.5,
    borderColor: Colors.border,
    borderRadius: Radius.element,
    padding: Spacing.md,
    marginVertical: Spacing.sm,
  },
  switchLabel: {
    fontSize: Typography.sizes.label,
    fontWeight: Typography.weights.medium,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
  },
  switchSubtitle: {
    fontSize: Typography.sizes.micro,
    color: Colors.textMuted,
    fontFamily: Typography.fontFamily,
    marginTop: 2,
  },
  infoBox: {
    backgroundColor: Colors.ctaPale,
    borderWidth: 0.5,
    borderColor: Colors.ctaLight,
    borderRadius: Radius.element,
    padding: Spacing.md,
    marginVertical: Spacing.md,
  },
  infoText: {
    fontSize: Typography.sizes.micro,
    lineHeight: 18,
    color: Colors.cta,
    fontFamily: Typography.fontFamily,
  },
  abnWarning: {
    marginTop: -Spacing.xs,
    marginBottom: Spacing.sm,
    fontSize: Typography.sizes.micro,
    lineHeight: 18,
    color: Colors.warning,
    fontFamily: Typography.fontFamily,
  },
  abnHint: {
    marginTop: -Spacing.xs,
    marginBottom: Spacing.sm,
    fontSize: Typography.sizes.micro,
    color: Colors.textMuted,
    fontFamily: Typography.fontFamily,
  },
  consentSection: {
    marginVertical: Spacing.md,
    borderTopWidth: 0.5,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  consentHeader: {
    fontSize: Typography.sizes.label,
    fontWeight: Typography.weights.medium,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
    marginBottom: Spacing.xs,
  },
  consentHint: {
    fontSize: Typography.sizes.micro,
    color: Colors.textMuted,
    fontFamily: Typography.fontFamily,
    marginBottom: Spacing.sm,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.xs,
    minHeight: 44, // Touch target guideline
  },
  consentText: {
    flex: 1,
    marginLeft: Spacing.md,
    fontSize: Typography.sizes.label,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
  },
  linkText: {
    color: Colors.cta,
    fontWeight: Typography.weights.medium,
  },
  missingHint: {
    marginTop: Spacing.sm,
    fontSize: Typography.sizes.micro,
    lineHeight: 18,
    color: Colors.textMuted,
    fontFamily: Typography.fontFamily,
  },
  button: {
    marginTop: Spacing.md,
    marginBottom: Spacing.xl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalContainer: {
    backgroundColor: Colors.elevated,
    borderRadius: Radius.lg,
    width: '100%',
    padding: Spacing.lg,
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
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.border,
    paddingBottom: Spacing.md,
    marginBottom: Spacing.md,
  },
  modalTitle: {
    flex: 1,
    flexShrink: 1,
    paddingRight: Spacing.sm,
    fontSize: Typography.sizes.title,
    fontWeight: Typography.weights.semiBold,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
  },
  modalCloseButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollContent: {
    paddingRight: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  modalSectionTitle: {
    fontSize: Typography.sizes.label,
    fontWeight: Typography.weights.semiBold,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  modalText: {
    fontSize: Typography.sizes.body,
    lineHeight: 22,
    color: Colors.textPrimary,
    fontFamily: Typography.fontFamily,
    marginBottom: Spacing.sm,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.sm,
    borderTopWidth: 0.5,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
    marginTop: Spacing.md,
  },
  modalFooterAction: {
    flex: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.circle,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.elevated,
    borderWidth: 0.5,
    borderColor: Colors.border,
    marginBottom: Spacing.xs,
  },
})
