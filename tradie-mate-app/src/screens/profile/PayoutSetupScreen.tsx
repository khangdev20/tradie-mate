import React, { useState } from 'react'
import { AccessibilityInfo, Linking, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, ListGroup, ListRow, NavHeader, Screen, ScreenFooter } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import api from '../../services/apiService'

type Props = NativeStackScreenProps<ProfileStackParamList, 'PayoutSetup'>

const PAYOUTS = [
  { name: 'Schedule', value: 'Next business day' },
  { name: 'Card fees', value: 'Charged by Stripe' },
]

export function PayoutSetupScreen({ navigation }: Props) {
  const styles = useStyles()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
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

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Get paid" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {error ? <Banner tone="warning" title={error} /> : null}
          <Button label="Continue with Stripe" size="lg" loading={loading} accessibilityHint="Opens Stripe in your browser" onPress={openStripe} />
          <AppText variant="caption" tone="muted" align="center">
            Stripe verifies your identity and holds your bank details, not TradieMate.
          </AppText>
        </ScreenFooter>
      }
    >
      <AppText tone="muted">
        Customers pay you directly. The money goes to your bank. TradieMate never holds it.
      </AppText>
      <View style={styles.section}>
        <AppText variant="label" tone="muted">Payouts</AppText>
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
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  section: { gap: t.space.xs },
}))
