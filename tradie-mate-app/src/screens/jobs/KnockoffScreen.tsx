import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { JobsStackParamList } from '../../app/navigation/types'
import { AppText, Card, ChatBubble, DayPicker, HeroValue, NavHeader, Screen, Switch, SwitchRow, WEEK_DAYS } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<JobsStackParamList, 'Knockoff'>

const WORKING_DAYS = [true, true, true, true, true, true, false]
const AUTO_REPLY = "Hi, it's Dave. I've knocked off for the day and will reply tomorrow morning."

export function KnockoffScreen({ navigation }: Props) {
  const styles = useStyles()
  const [enabled, setEnabled] = useState(true)
  const [days, setDays] = useState(WORKING_DAYS)
  const [reply, setReply] = useState(true)
  const [urgent, setUrgent] = useState(true)
  const [summary, setSummary] = useState(true)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Knock-off" onLeadingPress={navigation.goBack} />}
    >
      <AppText tone="muted">After your finish time the app goes quiet, so work stays at work.</AppText>
      <Card tone="soft" style={styles.hours}>
        <View style={styles.hoursLabels}>
          <HeroValue
            label="Quiet from"
            value="4:30"
            suffix="PM"
            labelRight={
              <View style={styles.toggle}>
                <Switch accessibilityLabel="Knock-off mode" value={enabled} onValueChange={setEnabled} />
              </View>
            }
          />
          <AppText variant="label" tone="muted">Working days</AppText>
        </View>
        <ScrollView horizontal contentContainerStyle={styles.days}>
          <DayPicker value={days} onChange={setDays} style={styles.picker} />
        </ScrollView>
      </Card>
      <View>
        <SwitchRow title="Auto-reply to customers" subtitle="Sent once, after your finish time" value={reply} onValueChange={setReply} />
        {reply ? (
          <View style={styles.message}>
            <AppText variant="label" tone="muted">What customers see</AppText>
            <ChatBubble text={AUTO_REPLY} accessibilityLabelPrefix="Auto-reply preview" />
          </View>
        ) : null}
        <SwitchRow title="Urgent messages still ring" subtitle="Customers can mark a message urgent" value={urgent} onValueChange={setUrgent} />
        <SwitchRow title="Morning summary" subtitle="One short list at 6:30 AM" value={summary} onValueChange={setSummary} divider={false} />
      </View>
      <AppText variant="caption" tone="muted">Payment and document alerts still come through.</AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.m, paddingVertical: t.space.ml },
  hours: { gap: t.space.sm, marginHorizontal: -t.space.s, paddingHorizontal: t.space.xs },
  hoursLabels: { gap: t.space.sm, paddingHorizontal: t.space.m },
  toggle: { minHeight: t.size.touch, justifyContent: 'center' },
  days: { flexGrow: 1 },
  picker: { flexGrow: 1, minWidth: WEEK_DAYS.length * t.size.touch + (WEEK_DAYS.length - 1) * 6 },
  message: { gap: t.space.s, paddingVertical: t.space.sm },
}))
