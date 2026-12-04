import React from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, EmptyState, NavHeader, Screen } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'TaxReport'>

/**
 * Slice 1 interim (ADR-0047): no invented figures, no Xero/Share.
 * Slice 2 replaces this with Core BAS for owners.
 */
export function TaxReportScreen({ navigation }: Props) {
  const styles = useStyles()
  return (
    <Screen
      contentStyle={styles.content}
      header={<NavHeader title="Tax report" onLeadingPress={navigation.goBack} />}
    >
      <EmptyState
        title="Tax report is not available yet"
        message="When it is ready, it will use your paid invoices and expenses. No amounts are shown here until then."
      />
      <AppText variant="caption" tone="muted" style={styles.note}>
        Guide only when live — not tax advice. Check figures with your accountant.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  note: { textAlign: 'center' },
}))
