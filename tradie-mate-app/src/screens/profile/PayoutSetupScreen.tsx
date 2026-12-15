import React, { useEffect, useState } from 'react'
import { AccessibilityInfo, Linking, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Banner,
  Button,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  StatusText,
  type StatusTone,
} from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import api from '../../services/apiService'
import type { OnboardingStatusPayload } from '../../utils/readiness'
import { samplePayoutBankStatus, samplePayoutIdentityStatus } from '../../sample/business'

type Props = NativeStackScreenProps<ProfileStackParamList, 'PayoutSetup'>

type SetupStatus = { label: string; tone: StatusTone }

const PAYOUTS = [
  { name: 'Schedule', value: 'Next business day' },
  { name: 'Card fees', value: 'Charged by Stripe' },
]

const DONE: SetupStatus = { label: 'Done', tone: 'positive' }
const TO_DO: SetupStatus = { label: 'To do', tone: 'warning' }

/** Business details status from the real ABN check (`GET /onboarding/status`), same rule as Readiness. */
export function businessDetailsStatus(onboarding: OnboardingStatusPayload | null | undefined): SetupStatus | undefined {
  if (!onboarding) return undefined
  const tradie = onboarding.tradie
  if (tradie?.abn_verified || tradie?.abn_verification_status === 'VERIFIED') return DONE
  if (tradie?.abn_verification_status === 'PENDING_MANUAL_REVIEW') return { label: 'In review', tone: 'warning' }
  return TO_DO
}

const sampleStatus = (value: 'Done' | 'To do' | undefined): SetupStatus | undefined =>
  value === undefined ? undefined : value === 'Done' ? DONE : TO_DO

export function PayoutSetupScreen({ navigation }: Props) {
  const styles = useStyles()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Unknown until the API answers: no status is shown for a check we have not read.
  const [onboarding, setOnboarding] = useState<OnboardingStatusPayload | null>(null)

  useEffect(() => {
    let active = true
    ;(api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>)
      .then((res) => {
        if (active) setOnboarding(res?.data ?? null)
      })
      .catch(() => {
        if (active) setOnboarding(null)
      })
    return () => {
      active = false
    }
  }, [])

  const openStripe = async () => {
    setError('')
    setLoading(true)
    try {
      const { data } = await api.post<unknown, { data: { url: string } }>('/earnings/connect-onboarding')
      await Linking.openURL(data.url)
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to open Stripe.'
      setError(message)
      AccessibilityInfo.announceForAccessibility(message)
    } finally {
      setLoading(false)
    }
  }

  // Identity and bank live in the Stripe Connect account, which no app endpoint reads yet:
  // dev builds show sample statuses, release builds show the rows without a status (ADR-0057).
  const steps = [
    {
      key: 'business',
      name: 'Business details',
      meta: 'ABN',
      status: businessDetailsStatus(onboarding),
      hint: 'Opens your business readiness',
      onPress: () => navigation.navigate('Readiness'),
    },
    {
      key: 'identity',
      name: 'Identity check',
      meta: 'Driver licence',
      status: sampleStatus(samplePayoutIdentityStatus()),
      hint: 'Opens Stripe in your browser',
      onPress: openStripe,
    },
    {
      key: 'bank',
      name: 'Bank account',
      meta: 'Add where your payouts go',
      status: sampleStatus(samplePayoutBankStatus()),
      hint: 'Opens Stripe in your browser',
      onPress: openStripe,
    },
  ]

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Get paid" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter>
          {error ? <Banner tone="warning" title={error} /> : null}
          <Button label="Continue with Stripe" size="lg" loading={loading} accessibilityHint="Opens Stripe in your browser" onPress={openStripe} />
          <AppText variant="caption" tone="subtle" align="center">
            Stripe verifies your identity and holds your bank details, not TradieMate.
          </AppText>
        </ScreenFooter>
      }
    >
      <AppText tone="muted">
        Customers pay you directly. The money goes to your bank. TradieMate never holds it.
      </AppText>

      <ListGroup style={styles.steps}>
        {steps.map((step, index) => (
          <ListRow
            key={step.key}
            title={step.name}
            subtitle={step.meta}
            trailing={step.status ? <StatusText label={step.status.label} tone={step.status.tone} /> : undefined}
            accessibilityLabel={[step.name, step.meta, step.status?.label].filter(Boolean).join(', ')}
            accessibilityHint={step.hint}
            chevron
            divider={index < steps.length - 1}
            onPress={step.onPress}
          />
        ))}
      </ListGroup>

      <View>
        <SectionLabel label="Payouts" style={styles.sectionLabel} />
        <ListGroup>
          {PAYOUTS.map((item, index) => (
            <ListRow key={item.name} title={item.name} value={item.value} valueTone="muted" divider={index < PAYOUTS.length - 1} />
          ))}
        </ListGroup>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.ml, paddingBottom: t.space.ml },
  steps: { marginTop: t.space.ml },
  // Board: section heading 22 px below the list above, 2 px above its own list.
  sectionLabel: { marginTop: t.space.ml + t.space.xxs, marginBottom: t.space.xxs },
}))
