import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  StatusText,
  SwitchRow,
} from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>

const PAYOUT_ACCOUNT = 'CommBank · ending 4821'
const VERSION = 'Version 1.0.0'

export function SettingsScreen({ navigation }: Props) {
  const styles = useStyles()
  const [payments, setPayments] = useState({ tapToPay: true, gst: true })
  const [notifications, setNotifications] = useState({ jobs: true, payments: true, documents: false })
  const [darkMode, setDarkMode] = useState(false)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Settings" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <View style={styles.legal}>
            <AppText variant="caption" tone="muted">Help · Privacy · Terms</AppText>
            <AppText variant="caption" tone="muted">{VERSION}</AppText>
          </View>
        </ScreenFooter>
      }
    >
      <View style={styles.section}>
        <SectionLabel label="Payments" />
        <ListGroup>
          <SwitchRow
            title="Tap to Pay"
            subtitle="Take card payments on this phone"
            value={payments.tapToPay}
            onValueChange={(next) => setPayments((current) => ({ ...current, tapToPay: next }))}
          />
          <SwitchRow
            title="Add GST to invoices"
            subtitle="Turn off if not registered for GST"
            value={payments.gst}
            onValueChange={(next) => setPayments((current) => ({ ...current, gst: next }))}
          />
          <ListRow
            title="Payout account"
            subtitle={PAYOUT_ACCOUNT}
            chevron
            divider={false}
            accessibilityHint="Opens payout setup"
            onPress={() => navigation.navigate('PayoutSetup')}
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <SectionLabel label="Notifications" />
        <ListGroup>
          <SwitchRow
            title="New jobs"
            value={notifications.jobs}
            onValueChange={(next) => setNotifications((current) => ({ ...current, jobs: next }))}
          />
          <SwitchRow
            title="Payments received"
            value={notifications.payments}
            onValueChange={(next) => setNotifications((current) => ({ ...current, payments: next }))}
          />
          <SwitchRow
            title="Document reminders"
            value={notifications.documents}
            divider={false}
            onValueChange={(next) => setNotifications((current) => ({ ...current, documents: next }))}
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <SectionLabel label="App" />
        <ListGroup>
          <SwitchRow
            title="Dark mode"
            value={darkMode}
            onValueChange={setDarkMode}
          />
          <ListRow
            title="Xero"
            trailing={<StatusText label="Connected" tone="positive" />}
          />
          <ListRow
            title="Offline sync"
            value="Syncs on Wi-Fi only"
            valueTone="muted"
            divider={false}
          />
        </ListGroup>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.sm, paddingBottom: t.space.ml, gap: t.space.l },
  section: { gap: t.space.xxs },
  legal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
}))
