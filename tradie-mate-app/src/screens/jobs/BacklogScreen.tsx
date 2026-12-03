import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { JobsStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, Card, HeroValue, ListGroup, ListRow, NavHeader, Screen, ScreenFooter } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<JobsStackParamList, 'Backlog'>

const UNPAID = [
  { customer: 'Sarah K.', detail: '12 days overdue · Blocked drain', amount: '$1,420', late: true },
  { customer: 'Mark T.', detail: '5 days overdue · Hot water swap', amount: '$980', late: true },
  { customer: 'Ella R.', detail: 'Due Friday · Tap leak', amount: '$750', late: false },
]
const QUOTES = [
  { customer: 'J. Nguyen', detail: 'Sent 18 days ago · Deck lights', amount: '$640' },
  { customer: 'P. Singh', detail: 'Sent 9 days ago · Ceiling fan', amount: '$190' },
]

export function BacklogScreen({ navigation }: Props) {
  const styles = useStyles()
  const [showMore, setShowMore] = useState(false)
  const [previewed, setPreviewed] = useState(false)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Money owed" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {previewed ? <Banner tone="positive" title="Reminders previewed for 3 customers" /> : null}
          <Button label="Remind 3 customers" accessibilityHint="Previews reminders for the unpaid invoices" onPress={() => setPreviewed(true)} />
        </ScreenFooter>
      }
    >
      <Card tone="soft">
        <HeroValue label="You're owed" value="$4,280" delta="3 invoices and 4 quotes waiting" deltaTone="muted" />
      </Card>
      <View style={styles.section}>
        <View style={styles.summary}>
          <AppText variant="label" tone="muted" weight="500">Unpaid invoices</AppText>
          <AppText variant="label" weight="600">$3,150</AppText>
        </View>
        <ListGroup>
          {UNPAID.map((invoice, index) => (
            <ListRow
              key={invoice.customer}
              title={invoice.customer}
              subtitle={invoice.detail}
              subtitleTone={invoice.late ? 'danger' : 'muted'}
              value={invoice.amount}
              divider={index < UNPAID.length - 1}
            />
          ))}
        </ListGroup>
      </View>
      <View style={styles.section}>
        <View style={styles.summary}>
          <AppText variant="label" tone="muted" weight="500">Quotes with no reply</AppText>
          <AppText variant="label" weight="600">$1,130</AppText>
        </View>
        <ListGroup>
          {QUOTES.map((quote) => (
            <ListRow key={quote.customer} title={quote.customer} subtitle={quote.detail} value={quote.amount} />
          ))}
          <ListRow
            title="2 more"
            subtitle={showMore ? '2 quotes waiting for a reply' : undefined}
            value="$300"
            chevron={!showMore}
            divider={false}
            accessibilityHint={showMore ? 'Hides the remaining quote summary' : 'Shows the remaining quote summary'}
            onPress={() => setShowMore((current) => !current)}
          />
        </ListGroup>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  section: { gap: t.space.xs },
  summary: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.s },
}))
