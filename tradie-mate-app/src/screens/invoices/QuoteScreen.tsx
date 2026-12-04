import React from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { AppText, EmptyState, NavHeader, Screen } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'Quote'>

/** Honest placeholder until Slice 4 (quotes write path). ADR-0047. */
export function QuoteScreen({ navigation }: Props) {
  const styles = useStyles()
  return (
    <Screen
      contentStyle={styles.content}
      header={<NavHeader title="Quotes" onLeadingPress={navigation.goBack} />}
    >
      <EmptyState
        title="Quotes are coming soon"
        message="You can still create an invoice from a job. Sending quotes from the app is not available yet."
      />
      <AppText variant="caption" tone="muted" style={styles.note}>
        Nothing on this screen is saved or sent.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.sm },
  note: { textAlign: 'center' },
}))
