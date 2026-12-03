import React, { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { AppTabParamList, JobsStackParamList } from '../../app/navigation/types'
import { AppText, Button, Card, HeroValue, KeyValue, ListGroup, ListRow, NavHeader, Screen, ScreenFooter, StatusText, TextField } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<JobsStackParamList, 'Deadlines'>

const BAS = {
  quarter: 'Next BAS · Oct to Dec quarter',
  date: '28 Feb',
  status: '96 days to go',
  collected: '$1,180',
  purchases: '$412',
  payable: '$768',
}
const DEADLINES = [
  { title: 'Ute registration', date: '12 Dec', status: '18 days', soon: true },
  { title: 'Super for staff', date: '28 Jan', status: '65 days', soon: false },
  { title: 'End of financial year', date: '30 Jun', status: '218 days', soon: false },
]

export function DeadlinesScreen({ navigation }: Props) {
  const styles = useStyles()
  const [deadlines, setDeadlines] = useState(DEADLINES)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabParamList>>()
  const canSave = !!title.trim() && !!date.trim()

  function saveDeadline() {
    if (!canSave) return

    setDeadlines((current) => [...current, { title: title.trim(), date: date.trim(), status: 'Added', soon: false }])
    setAdding(false)
    setTitle('')
    setDate('')
    Keyboard.dismiss()
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Deadlines" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <View style={styles.actions}>
            <Button
              label="Tax report"
              variant="secondary"
              fullWidth={false}
              style={styles.action}
              role="link"
              onPress={() => tabs?.navigate('Profile', { screen: 'TaxReport', initial: false })}
            />
            <Button
              label={adding ? 'Save deadline' : 'Add a deadline'}
              fullWidth={false}
              style={styles.action}
              disabled={adding && !canSave}
              onPress={adding ? saveDeadline : () => setAdding(true)}
            />
          </View>
        </ScreenFooter>
      }
    >
      <Card tone="soft" style={styles.bas}>
        <HeroValue label={BAS.quarter} value={BAS.date} delta={BAS.status} deltaTone="muted" />
        <ListGroup>
          <KeyValue label="GST collected" value={BAS.collected} />
          <KeyValue label="GST on purchases" value={BAS.purchases} />
          <KeyValue label="GST to pay so far" value={BAS.payable} strong divider={false} />
        </ListGroup>
        <AppText variant="caption" tone="muted">An estimate, not tax advice. Check it with your accountant.</AppText>
      </Card>
      <View style={styles.section}>
        <AppText variant="label" tone="muted" weight="500">Coming up</AppText>
        <ListGroup>
          {deadlines.map((deadline, index) => (
            <ListRow
              key={index}
              title={deadline.title}
              subtitle={deadline.date}
              value={deadline.status}
              valueTone="muted"
              trailing={deadline.soon ? <StatusText label={deadline.status} tone="warning" /> : undefined}
              divider={index < deadlines.length - 1}
            />
          ))}
        </ListGroup>
      </View>
      <AppText variant="caption" tone="muted">We remind you 14, 7, 3 and 1 days before each deadline.</AppText>
      {adding ? (
        <Card tone="soft" style={styles.bas}>
          <TextField label="Deadline name" accessibilityLabel="Deadline name" value={title} onChangeText={setTitle} autoFocus />
          <TextField label="Due date" accessibilityLabel="Deadline due date" value={date} onChangeText={setDate} />
          <Button label="Cancel" variant="text" size="sm" onPress={() => setAdding(false)} />
        </Card>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  bas: { gap: t.space.sm },
  section: { gap: t.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  action: { flexGrow: 1 },
}))
