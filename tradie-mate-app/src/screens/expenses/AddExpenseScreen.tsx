import React from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, EmptyState, NavHeader, Screen } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'AddExpense'>

/**
 * Interim honesty until app wiring (ADR-0047). No preview save banner, no OCR mock.
 */
export function AddExpenseScreen({ navigation }: Props) {
  const styles = useStyles()
  return (
    <Screen
      contentStyle={styles.content}
      header={<NavHeader title="Add expense" leading="close" onLeadingPress={navigation.goBack} />}
    >
      <EmptyState
        title="Add expense is coming soon"
        message="You will be able to save expenses with an explicit GST claim toggle once this screen is wired to Core."
      />
      <AppText variant="caption" tone="muted" style={styles.note}>
        Nothing is saved from this screen.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  note: { textAlign: 'center' },
}))
