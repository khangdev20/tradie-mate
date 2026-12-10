import React, { useCallback, useState } from 'react'
import { AccessibilityInfo, Alert, View } from 'react-native'
import {
  AppText,
  Button,
  HeroValue,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  TapToPayStatus,
  makeStyles,
  useHaptics,
  type TapToPayState,
} from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useAuthStore } from '../../store/auth.store'
import {
  collectTerminalPayment,
  getConnectionToken,
  readPaymentStatus,
  terminalSdk,
} from '../../services/stripeTerminal'

type Props = {
  route: { params: { invoiceId: string; amountCents: number } }
  navigation: { goBack: () => void; popToTop: () => void }
}
type CollectCard = (invoiceId: string, onStatus: (status: string) => void) => Promise<'paid' | 'pending'>

export function PaymentScreen(props: Props) {
  const profileId = useAuthStore((state) => state.profileContext?.activeProfile.id)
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
  return (
    <PaymentView
      {...props}
      collectCard={(id, onStatus) => collectTerminalPayment(terminal, id, props.profileId, onStatus)}
    />
  )
}

function PaymentView({
  route,
  navigation,
  profileId,
  collectCard,
}: Props & { profileId?: string; collectCard?: CollectCard }) {
  const { invoiceId, amountCents } = route.params
  const { isConnected } = useNetworkState()
  const { hasEntitlement } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { triggerSuccess } = useHaptics()
  const styles = useStyles()
  const [step, setStep] = useState<'ready' | 'working' | 'paid' | 'pending' | 'cashQueued'>('ready')
  const [paidMethod, setPaidMethod] = useState<'card' | 'cash' | null>(null)
  const [message, setMessage] = useState('')

  const announce = (text: string) => {
    setMessage(text)
    AccessibilityInfo.announceForAccessibility(text)
  }

  const showStatus = (status: 'paid' | 'pending' | 'cashQueued', method?: 'card' | 'cash') => {
    setStep(status)
    if (method) setPaidMethod(method)
    if (status === 'paid') triggerSuccess()
    announce(
      status === 'paid'
        ? 'Invoice paid'
        : status === 'cashQueued'
          ? 'Cash payment queued for sync'
          : 'Payment confirmation pending',
    )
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
      showStatus(status, status === 'paid' ? 'card' : undefined)
    } catch (error) {
      setStep('ready')
      announce(error instanceof Error ? error.message : 'Unable to start the card payment.')
    }
  }

  const recordCash = async () => {
    if (!profileId || step === 'working') return
    if (!isConnected) {
      if (addToQueue('RECORD_CASH_PAYMENT', { invoiceId })) showStatus('cashQueued', 'cash')
      else announce('Open your organisation profile before recording cash offline.')
      return
    }

    setStep('working')
    announce('Recording cash payment')
    try {
      await api.post(
        '/payments/record-cash',
        { invoiceId },
        { headers: { 'X-Expected-Profile-Id': profileId } },
      )
      showStatus('paid', 'cash')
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
    showStatus(status === 'PAID' ? 'paid' : 'pending', status === 'PAID' ? 'card' : undefined)
  }

  const done = step === 'paid' || step === 'cashQueued'
  const pending = step === 'pending'
  const working = step === 'working'
  const cardUnavailable = !collectCard || !isConnected

  const statusState: TapToPayState =
    step === 'paid' || step === 'cashQueued'
      ? 'done'
      : step === 'working'
        ? 'reading'
        : step === 'pending'
          ? 'failed'
          : 'ready'

  const statusHeadline =
    step === 'paid'
      ? paidMethod === 'cash'
        ? 'Paid in cash'
        : 'Paid by card'
      : step === 'cashQueued'
        ? 'Cash payment queued'
        : step === 'pending'
          ? 'Payment confirmation pending'
          : step === 'working'
            ? message || 'Preparing Tap to Pay'
            : cardUnavailable
              ? 'Ready for cash'
              : 'Hold card here'

  const statusMessage =
    step === 'paid'
      ? 'Invoice paid'
      : step === 'cashQueued'
        ? 'We will record the payment when this profile is back online.'
        : step === 'pending'
          ? 'Check the payment before asking the customer to pay again.'
          : step === 'working'
            ? 'Keep the phone steady until complete.'
            : message ||
              (cardUnavailable
                ? 'Tap to Pay needs a compatible device and an internet connection.'
                : 'Accept a contactless card, phone or watch using this device.')

  const gstIncludedCents = Math.round(amountCents / 11)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Collect payment" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {done ? (
            <>
              {step === 'paid' ? (
                <AppText variant="caption" tone="subtle" align="center">
                  Paid invoices can't be edited. Fix a mistake with a credit note.
                </AppText>
              ) : null}
              <Button label="Done" size="lg" onPress={navigation.popToTop} />
            </>
          ) : (
            <>
              {pending ? (
                <Button
                  label="Check payment status"
                  size="lg"
                  disabled={!isConnected}
                  onPress={checkPayment}
                />
              ) : null}
              <Button
                label={pending ? 'Resume Tap to Pay' : 'Start Tap to Pay'}
                size="lg"
                loading={working}
                disabled={cardUnavailable || !profileId || working}
                onPress={beginCard}
              />
              {!pending ? (
                <Button
                  label="Record cash payment"
                  size="lg"
                  variant="secondary"
                  disabled={!profileId || working}
                  onPress={recordCash}
                />
              ) : null}
            </>
          )}
        </ScreenFooter>
      }
    >
      <HeroValue label="Total to collect" value={formatAUD(amountCents)} size="display" />

      <TapToPayStatus
        state={statusState}
        headline={statusHeadline}
        message={statusMessage}
        style={step === 'paid' ? styles.paidPanel : undefined}
      />

      {step === 'paid' ? (
        <View style={styles.breakdown}>
          <ListGroup>
            <ListRow
              title={paidMethod === 'cash' ? 'Cash received' : 'Amount paid'}
              value={formatAUD(amountCents)}
            />
            <ListRow title="GST included" value={formatAUD(gstIncludedCents)} />
            <ListRow
              title="Card fee"
              value={paidMethod === 'cash' ? '$0.00' : 'Charged by Stripe'}
              valueTone={paidMethod === 'cash' ? 'accent' : 'muted'}
            />
            <ListRow
              title="Counted in"
              value="Earnings and tax report"
              divider={false}
            />
          </ListGroup>
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    gap: t.space.ml,
    paddingVertical: t.space.ml,
  },
  paidPanel: {
    minHeight: 210,
    flex: 0,
    paddingVertical: t.space.xl,
  },
  breakdown: {
    marginTop: -t.space.s,
  },
}))
