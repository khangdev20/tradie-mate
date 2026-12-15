import React, { useEffect, useState } from 'react'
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
} from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import api from '../../services/apiService'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>

const VERSION = 'Version 1.0.0'

export function SettingsScreen({ navigation }: Props) {
  const styles = useStyles()
  // Unknown until the API answers: never show a status we have not read.
  const [xeroConnected, setXeroConnected] = useState<boolean>()

  useEffect(() => {
    api.get('/integrations/xero/status')
      .then((res: any) => setXeroConnected(res?.data?.isConnected))
      .catch(() => setXeroConnected(undefined))
  }, [])

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Settings" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter>
          <View style={styles.legal}>
            <AppText variant="caption" tone="subtle">Help · Privacy · Terms</AppText>
            <AppText variant="caption" tone="subtle">{VERSION}</AppText>
          </View>
        </ScreenFooter>
      }
    >
      <View style={styles.section}>
        <SectionLabel label="Payments" />
        <ListGroup>
          <ListRow
            title="Payout account"
            chevron
            divider={false}
            accessibilityHint="Opens payout setup"
            onPress={() => navigation.navigate('PayoutSetup')}
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <SectionLabel label="App" />
        <ListGroup>
          <ListRow
            title="Xero"
            trailing={
              xeroConnected === undefined ? undefined : xeroConnected ? (
                <StatusText label="Connected" tone="positive" emphasis="quiet" />
              ) : (
                <AppText variant="label" tone="muted">Not connected</AppText>
              )
            }
            accessibilityLabel={
              xeroConnected === undefined ? 'Xero' : `Xero, ${xeroConnected ? 'Connected' : 'Not connected'}`
            }
            chevron
            onPress={() => navigation.navigate('Integrations')}
          />
          <ListRow title="Offline sync" chevron divider={false} onPress={() => navigation.navigate('SyncHealth')} />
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
