import React, { useState } from 'react'
import { View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import {
  AmountField,
  AppText,
  Banner,
  Button,
  Card,
  ExpandableOption,
  NavHeader,
  Screen,
  ScreenFooter,
} from '@tradiemate/ui-native'
import { makeStyles, useTheme } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'PayOptions'>
type Method = 'qr' | 'link' | 'payid' | 'cash'

const JOB = 'Sarah Kowalski · Blocked drain, Kitchen'
const CUSTOMER_MOBILE = '0412 345 678'
const PAYID_NAME = "Dave's Plumbing"
const QR_MODULES = 21

function buildQr(): boolean[][] {
  const grid = Array.from({ length: QR_MODULES }, () => Array<boolean>(QR_MODULES).fill(false))
  let seed = 286
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const inFinder = (row: number, col: number) =>
    (row < 7 && col < 7) || (row < 7 && col >= QR_MODULES - 7) || (row >= QR_MODULES - 7 && col < 7)
  for (let row = 0; row < QR_MODULES; row += 1) {
    for (let col = 0; col < QR_MODULES; col += 1) {
      if (inFinder(row, col)) continue
      grid[row][col] = next() > 0.5
    }
  }
  const drawFinder = (row0: number, col0: number) => {
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 7; col += 1) {
        const edge = row === 0 || row === 6 || col === 0 || col === 6
        const core = row >= 2 && row <= 4 && col >= 2 && col <= 4
        grid[row0 + row][col0 + col] = edge || core
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, QR_MODULES - 7)
  drawFinder(QR_MODULES - 7, 0)
  return grid
}

const QR = buildQr()

export function PayOptionsScreen({ navigation, route }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const amountCents = route.params?.amountCents ?? 28600
  const [open, setOpen] = useState<Method | null>(null)
  const [amount, setAmount] = useState((amountCents / 100).toFixed(2))
  const [linkSent, setLinkSent] = useState(false)

  const toggle = (method: Method) => {
    setOpen((current) => (current === method ? null : method))
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Other ways to pay" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter>
          <AppText variant="caption" tone="muted">
            Every payment gets a receipt and counts in your tax report.
          </AppText>
          <Button label="Back to tap to pay" variant="secondary" onPress={navigation.goBack} />
        </ScreenFooter>
      }
    >
      <View style={styles.amountBlock}>
        <AppText variant="label" tone="muted">{JOB}</AppText>
        <AppText variant="display">{formatAUD(amountCents)}</AppText>
      </View>

      <View style={styles.options}>
        <ExpandableOption
          icon="qr"
          title="Show QR code"
          subtitle="Customer scans with their phone"
          expanded={open === 'qr'}
          onToggle={() => toggle('qr')}
        >
          <View
            style={styles.qrCard}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Payment QR code for the customer to scan"
          >
            <Svg width={176} height={176} viewBox={`0 0 ${QR_MODULES} ${QR_MODULES}`}>
              <Rect x={0} y={0} width={QR_MODULES} height={QR_MODULES} fill={colors.surface} />
              {QR.flatMap((row, rowIndex) =>
                row.map((filled, colIndex) =>
                  filled ? (
                    <Rect
                      key={`${rowIndex}-${colIndex}`}
                      x={colIndex}
                      y={rowIndex}
                      width={1}
                      height={1}
                      fill={colors.text}
                    />
                  ) : null,
                ),
              )}
            </Svg>
          </View>
          <AppText variant="label" tone="muted" align="center">
            Ask Sarah to scan this
          </AppText>
        </ExpandableOption>

        <ExpandableOption
          icon="link"
          title="Send payment link"
          subtitle="Text or email a link"
          expanded={open === 'link'}
          onToggle={() => toggle('link')}
        >
          {linkSent ? <Banner tone="positive" title="Payment link sent to Sarah by text" /> : null}
          <Button
            label={`Send to ${CUSTOMER_MOBILE}`}
            accessibilityHint="Previews sending a payment link"
            onPress={() => setLinkSent(true)}
          />
        </ExpandableOption>

        <ExpandableOption
          icon="bank"
          title="PayID"
          subtitle="Pay from any Australian bank"
          expanded={open === 'payid'}
          onToggle={() => toggle('payid')}
        >
          <Card>
            <AppText variant="caption" tone="muted">PayID · Mobile</AppText>
            <AppText variant="headline" style={styles.payidValue}>{CUSTOMER_MOBILE}</AppText>
            <AppText variant="caption" tone="muted" style={styles.payidName}>Name: {PAYID_NAME}</AppText>
          </Card>
        </ExpandableOption>

        <ExpandableOption
          icon="cash"
          title="Cash"
          subtitle="Record cash you've been handed"
          expanded={open === 'cash'}
          onToggle={() => toggle('cash')}
        >
          <AmountField
            accessibilityLabel="Cash received"
            value={amount}
            onChangeText={(next) => {
              if (/^\d*(\.\d{0,2})?$/.test(next)) setAmount(next)
            }}
            caption="Change to give back $0.00"
          />
          <Button
            label="Mark as paid in cash"
            accessibilityHint="Previews recording this cash payment"
            style={styles.cashButton}
            onPress={() => navigation.navigate('CashPaid')}
          />
          <AppText variant="caption" tone="muted" align="center" style={styles.cashNote}>
            Counts in your earnings, GST and tax report.
          </AppText>
        </ExpandableOption>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.m, paddingBottom: t.space.l, gap: t.space.m },
  amountBlock: { gap: t.space.xxs },
  options: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
  qrCard: {
    alignSelf: 'center',
    width: 200,
    height: 200,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.sm,
  },
  payidValue: { marginTop: t.space.xxs },
  payidName: { marginTop: t.space.xs },
  cashButton: { marginTop: t.space.sm },
  cashNote: { marginTop: t.space.s },
}))
