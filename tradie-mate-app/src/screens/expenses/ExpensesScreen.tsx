import React from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, EmptyState, NavHeader, Screen } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Expenses'>

/**
 * Interim honesty until app wiring (ADR-0047 Slice 2 Core done; mobile wiring next).
 * Never show mock totals or invented expense rows.
 */
export function ExpensesScreen({ navigation }: Props) {
  const styles = useStyles()
  return (
    <Screen
      contentStyle={styles.content}
      header={<NavHeader title="Expenses" onLeadingPress={navigation.goBack} />}
    >
      <EmptyState
        title="Expenses are coming soon"
        message="Recording and listing expenses from the app is not available yet. No amounts are shown here until then."
      />
      <AppText variant="caption" tone="muted" style={styles.note}>
        Nothing on this screen is saved or claimed for GST.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  note: { textAlign: 'center' },
}))
