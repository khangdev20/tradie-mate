import React, { useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Pressable, View } from 'react-native'
import SignatureCanvas from 'react-native-signature-canvas'
import {
  AppText,
  Button,
  NavHeader,
  Screen,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { saveOfflineSignature } from '../../offline/repositories/invoiceRepository'

interface SignatureLineItem {
  description: string
  amountCents: number
}

function formatAud(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

export function SignatureScreen({ route, navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const {
    invoiceId,
    amountCents = 0,
    customerName,
    jobTitle,
    items,
  } = (route?.params ?? {}) as {
    invoiceId: string
    amountCents?: number
    customerName?: string
    jobTitle?: string
    items?: SignatureLineItem[]
  }
  const { isConnected } = useNetworkState()
  const { addToQueue } = useOfflineQueue()

  const canvasRef = useRef<any>(null)
  const [loading, setLoading] = useState(false)
  const [hasSigned, setHasSigned] = useState(false)

  const handleEnd = () => {
    setHasSigned(true)
  }

  const handleClear = () => {
    canvasRef.current?.clearSignature()
    setHasSigned(false)
  }

  const handleConfirm = () => {
    canvasRef.current?.readSignature()
  }

  const handleOK = async (signature: string) => {
    if (!hasSigned) {
      Alert.alert('Details Required', 'Please draw a signature first.')
      return
    }

    const payload = {
      invoiceId,
      signatureData: signature,
      timestamp: new Date().toISOString(),
    }

    if (!isConnected) {
      await saveOfflineSignature(invoiceId, signature)
      if (!addToQueue('SAVE_SIGNATURE', payload)) {
        Alert.alert('Signature not queued', 'Open your organisation profile before saving a signature offline.')
        return
      }
      Alert.alert(
        'Offline Signature',
        'Signature queued for sync. You can record cash offline.',
        [
          {
            text: 'OK',
            onPress: () => navigation.navigate('Payment', { invoiceId, amountCents }),
          },
        ],
      )
      return
    }

    try {
      setLoading(true)
      const res = (await api.patch(`/invoices/${invoiceId}/signature`, payload)) as any
      if (res && res.success) {
        AccessibilityInfo.announceForAccessibility('Signature saved')
        navigation.navigate('Payment', { invoiceId, amountCents })
      }
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to update signature.')
    } finally {
      setLoading(false)
    }
  }

  const webStyle = useMemo(
    () => `
      html, body { margin: 0; padding: 0; background-color: ${colors.surface}; }
      .m-signature-pad { border: none; box-shadow: none; margin: 0; background-color: ${colors.surface}; height: 100%; }
      .m-signature-pad--body { border: none; background-color: ${colors.surface}; height: 100%; }
      .m-signature-pad--body canvas { border-radius: 20px; }
      .m-signature-pad--footer { display: none; }
    `,
    [colors.surface],
  )

  return (
    <Screen
      scroll={false}
      header={
        <NavHeader
          title="Customer Signature"
          divider={false}
          onLeadingPress={() => navigation.goBack()}
        />
      }
      footer={
        <View style={styles.footer}>
          <Button
            label="Done"
            onPress={handleConfirm}
            disabled={!hasSigned || loading}
            loading={loading}
          />
        </View>
      }
    >
      <View style={styles.content}>
        <View style={styles.summary}>
          <AppText variant="label" tone="muted">
            {customerName ? `${customerName} agrees to pay for` : 'Customer agrees to pay for'}
          </AppText>
          <View style={styles.summaryHead}>
            <AppText variant="subtitle" style={styles.jobTitle} numberOfLines={2}>
              {jobTitle || 'Invoice payment'}
            </AppText>
            <AppText variant="stat" tabular>
              {formatAud(amountCents)}
            </AppText>
          </View>
          {Array.isArray(items) && items.length > 0 ? (
            <View style={styles.lineItems}>
              {items.map((item, idx) => (
                <View key={`${item.description}-${idx}`} style={styles.lineRow}>
                  <AppText variant="label" tone="muted" style={styles.lineDesc}>
                    {item.description}
                  </AppText>
                  <AppText variant="label" tone="muted" tabular>
                    {formatAud(item.amountCents)}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.padCard}>
          <SignatureCanvas
            ref={canvasRef}
            onOK={handleOK}
            onEnd={handleEnd}
            penColor={colors.ink}
            backgroundColor={colors.surface}
            descriptionText="Sign above the line"
            clearText="Clear"
            confirmText="Done"
            webStyle={webStyle}
          />
          <View style={styles.baselineWrap} pointerEvents="none">
            <View style={styles.baseline} />
            <AppText variant="caption" tone="subtle" style={styles.hint}>
              Sign above the line
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear signature"
            onPress={handleClear}
            style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
          >
            <AppText variant="bodySm" weight="500">
              Clear
            </AppText>
          </Pressable>
        </View>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    flex: 1,
    paddingTop: t.space.xs,
    paddingBottom: t.space.m,
  },
  summary: {
    marginBottom: t.space.m,
  },
  summaryHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: t.space.sm,
    marginTop: t.space.xs,
  },
  jobTitle: {
    flex: 1,
  },
  lineItems: {
    marginTop: t.space.s,
    gap: 2,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  lineDesc: {
    flex: 1,
  },
  padCard: {
    position: 'relative',
    flex: 1,
    minHeight: 280,
    borderRadius: t.radius.panel,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  baselineWrap: {
    position: 'absolute',
    left: t.space.l,
    right: t.space.l,
    bottom: t.space.ml,
  },
  baseline: {
    height: 1,
    backgroundColor: t.colors.hairlineStrong,
    marginBottom: t.space.sm,
  },
  hint: {},
  clearBtn: {
    position: 'absolute',
    right: t.space.s,
    top: t.space.s,
    minHeight: t.size.touch,
    paddingHorizontal: t.space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  footer: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.l,
    paddingTop: t.space.s,
  },
}))
