import React, { useCallback, useState } from 'react'
import { AccessibilityInfo, Alert, View } from 'react-native'
import { AppText, Banner, Button, HeroValue, NavHeader, Screen, ScreenFooter, makeStyles, useHaptics } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useAuthStore } from '../../store/auth.store'
import { collectTerminalPayment, getConnectionToken, readPaymentStatus, terminalSdk } from '../../services/stripeTerminal'

type Props = {
  route: { params: { invoiceId: string; amountCents: number } }
  navigation: { goBack: () => void; popToTop: () => void; navigate: (name: 'PayOptions', params: Props['route']['params']) => void }
}
type CollectCard = (invoiceId: string, onStatus: (status: string) => void) => Promise<'paid' | 'pending'>

export function PaymentScreen(props: Props) {
  const profileId = useAuthStore(state => state.profileContext?.activeProfile.id)
  const tokenProvider = useCallback(async () => {
    if (!profileId) throw new Error('An active organisation profile is required.')
    return getConnectionToken(profileId)
  }, [profileId])

  if (!terminalSdk || !profileId) return <PaymentView {...props} profileId={profileId} />

  return (
    <terminalSdk.StripeTerminalProvider key={profileId} tokenProvider={tokenProvider}>
      <TerminalPaymentView {...props} profileId={profileId} />
    </terminalSdk.StripeTerminalProvider>
  )
}

function TerminalPaymentView(props: Props & { profileId: string }) {
  const terminal = terminalSdk!.useStripeTerminal()
  return <PaymentView {...props} collectCard={(id, onStatus) => collectTerminalPayment(terminal, id, props.profileId, onStatus)} />
}

function PaymentView({ route, navigation, profileId, collectCard }: Props & { profileId?: string; collectCard?: CollectCard }) {
  const { invoiceId, amountCents } = route.params
  const { isConnected } = useNetworkState()
  const { hasEntitlement } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { triggerSuccess } = useHaptics()
  const styles = useStyles()
  const [step, setStep] = useState<'ready' | 'working' | 'paid' | 'pending' | 'cashQueued'>('ready')
  const [message, setMessage] = useState('')

  const announce = (text: string) => {
    setMessage(text)
    AccessibilityInfo.announceForAccessibility(text)
  }

  const showStatus = (status: 'paid' | 'pending' | 'cashQueued') => {
    setStep(status)
    if (status === 'paid') triggerSuccess()
    announce(status === 'paid' ? 'Invoice paid' :
      status === 'cashQueued' ? 'Cash payment queued for sync' : 'Payment confirmation pending')
  }

  const beginCard = async () => {
    if (!profileId || !collectCard || !isConnected || step === 'working') return
    if (!hasEntitlement('tapToPayEnabled')) {
      Alert.alert('Tap to Pay is locked', 'Upgrade to a plan with Tap to Pay to collect card payments.')
      return
    }
    setStep('working')
    announce('Preparing Tap to Pay')
    try {
      const status = await collectCard(invoiceId, announce)
      showStatus(status)
    } catch (error) {
      setStep('ready')
      announce(error instanceof Error ? error.message : 'Unable to start the card payment.')
    }
  }

  const recordCash = async () => {
    if (!profileId || step === 'working') return
    if (!isConnected) {
      if (addToQueue('RECORD_CASH_PAYMENT', { invoiceId })) showStatus('cashQueued')
      else announce('Open your organisation profile before recording cash offline.')
      return
    }

    setStep('working')
    announce('Recording cash payment')
    try {
      await api.post('/payments/record-cash', { invoiceId }, { headers: { 'X-Expected-Profile-Id': profileId } })
      showStatus('paid')
    } catch (error) {
      setStep('ready')
      announce(error instanceof Error ? error.message : 'Could not record cash payment.')
    }
  }

  const checkPayment = async () => {
    if (!isConnected || step === 'working') return
    setStep('working')
    announce('Checking the payment with Stripe')
    const status = await readPaymentStatus(invoiceId, profileId).catch(() => undefined)
    showStatus(status === 'PAID' ? 'paid' : 'pending')
  }

  const done = step === 'paid' || step === 'cashQueued'
  const pending = step === 'pending'
  const working = step === 'working'
  const cardUnavailable = !collectCard || !isConnected
  const statusTitle = step === 'paid' ? 'Invoice paid' :
    step === 'cashQueued' ? 'Cash payment queued' : pending ? 'Payment confirmation pending' : message

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Collect payment" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {done ? <Button label="Done" size="lg" onPress={navigation.popToTop} /> : (
            <>
              {pending && <Button label="Check payment status" size="lg" disabled={!isConnected} onPress={checkPayment} />}
              <Button label={pending ? 'Resume Tap to Pay' : 'Start Tap to Pay'} size="lg" loading={working}
                disabled={cardUnavailable || !profileId || working} onPress={beginCard} />
              {!pending && (
                <>
                  <Button label="Record cash payment" size="lg" variant="secondary" disabled={!profileId || working} onPress={recordCash} />
                  <Button label="Other ways to pay" size="lg" variant="secondary" disabled={working}
                    onPress={() => navigation.navigate('PayOptions', { invoiceId, amountCents })} />
                </>
              )}
            </>
          )}
        </ScreenFooter>
      }
    >
      <HeroValue label="Total to collect" value={formatAUD(amountCents)} size="display" />
      {statusTitle ? (
        <View accessibilityLiveRegion="polite">
          <Banner title={statusTitle} tone={step === 'paid' ? 'positive' : 'neutral'}
            message={pending ? 'Check the payment before asking the customer to pay again.' :
              step === 'cashQueued' ? 'We will record the payment when this profile is back online.' : undefined} />
        </View>
      ) : (
        <AppText tone="muted">
          {cardUnavailable ? 'Tap to Pay needs a compatible device and an internet connection.' :
            'Accept a contactless card, phone or watch using this device.'}
        </AppText>
      )}
    </Screen>
  )
}

const useStyles = makeStyles(t => ({ content: { gap: t.space.ml, paddingVertical: t.space.ml } }))
