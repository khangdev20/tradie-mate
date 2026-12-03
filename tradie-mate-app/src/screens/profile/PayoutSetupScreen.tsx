import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, ListGroup, ListRow, NavHeader, Screen, ScreenFooter, StatusText } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'PayoutSetup'>

const SETUP = [
  { name: 'Business details', detail: 'ABN 51 824 753 556', status: 'Done', tone: 'positive' },
  { name: 'Identity check', detail: 'Driver licence', status: 'Done', tone: 'positive' },
  { name: 'Bank account', detail: 'Add where your payouts go', status: 'To do', tone: 'warning' },
] as const
const PAYOUTS = [
  { name: 'Schedule', value: 'Next business day' },
  { name: 'Card fees', value: 'Charged by Stripe' },
]

export function PayoutSetupScreen({ navigation }: Props) {
  const styles = useStyles()
  const [preview, setPreview] = useState('')
  const previewBankSetup = () => setPreview('Bank connection preview')

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Get paid" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {preview ? <Banner tone="neutral" title={preview} /> : null}
          <Button label="Continue with Stripe" accessibilityHint="Previews connecting a payout bank account" onPress={previewBankSetup} />
          <AppText variant="caption" tone="muted" align="center">
            Stripe verifies your identity and holds your bank details, not TradieMate.
          </AppText>
        </ScreenFooter>
      }
    >
      <AppText tone="muted">
        Customers pay you directly. The money goes to your bank. TradieMate never holds it.
      </AppText>
      <ListGroup>
        {SETUP.map((item) => (
          <ListRow
            key={item.name}
            title={item.name}
            subtitle={item.detail}
            value={item.status}
            trailing={<StatusText label={item.status} tone={item.tone} />}
            chevron
            accessibilityHint="Shows this payout setup step"
            onPress={item.tone === 'warning' ? previewBankSetup : () => setPreview(`${item.name} complete in preview`)}
          />
        ))}
      </ListGroup>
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
