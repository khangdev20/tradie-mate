import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, Card, Fab, HeroValue, IconButton, LargeTitle, ListGroup, ListRow, Screen, ScreenFooter, StatStrip, StatusDot, StatusText } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Offline'>

const STATS = [
  { value: '3', label: 'Jobs' },
  { value: '2', label: 'To invoice' },
  { value: '$1,240', label: 'Expected' },
]
const NEXT_JOB = {
  name: 'Blocked drain, Kitchen',
  address: '14 Cleveland St, Paddington',
  customer: 'Sarah K. · Address saved for offline',
  time: '8:00',
  suffix: 'AM',
}
const QUEUE = [
  { title: 'Invoice INV-0042', detail: 'Saved on this phone' },
  { title: '2 job photos', detail: 'Queued to upload' },
  { title: 'Signature, Sarah K.', detail: 'Saved on this phone' },
]

export function OfflineScreen({ navigation }: Props) {
  const styles = useStyles()
  const [preview, setPreview] = useState('')

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      footer={
        <ScreenFooter>
          {preview ? <Banner tone="neutral" title={preview} /> : null}
          <Fab icon="plus" accessibilityLabel="New job" floating={false} style={styles.fab} onPress={() => setPreview('New job preview')} />
        </ScreenFooter>
      }
    >
      <IconButton icon="chevronLeft" accessibilityLabel="Back to Design catalog" onPress={navigation.goBack} />
      <LargeTitle title="Good morning, Dave" eyebrow="Tuesday 24 November" eyebrowRight={<StatusText label="Offline" tone="warning" size="sm" />} />
      <Banner tone="warning" icon="wifiOff" title="You're offline" message="Your jobs and invoices still work. 4 changes will sync when you're back in range." />
      <StatStrip items={STATS} />
      <Card style={styles.job}>
        <View style={styles.jobLabel}>
          <AppText variant="label" tone="muted">Next job</AppText>
          <AppText variant="label" tone="accent">In 40 min</AppText>
        </View>
        <HeroValue value={NEXT_JOB.time} suffix={NEXT_JOB.suffix} />
        <AppText variant="headline">{NEXT_JOB.name}</AppText>
        <AppText variant="bodySm" tone="muted">{NEXT_JOB.address}</AppText>
        <AppText variant="label" tone="muted">{NEXT_JOB.customer}</AppText>
        <Button
          label="Navigate"
          icon="navigate"
          size="md"
          accessibilityHint="Previews navigation to the saved job address"
          onPress={() => setPreview('Saved address preview')}
        />
      </Card>
      <View style={styles.queue}>
        <AppText variant="label" tone="muted">Waiting to sync</AppText>
        <ListGroup>
          {QUEUE.map((item, index) => (
            <ListRow key={item.title} title={item.title} subtitle={item.detail} leading={<StatusDot tone="warning" />} divider={index < QUEUE.length - 1} />
          ))}
        </ListGroup>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.m, paddingBottom: t.space.m },
  job: { gap: t.space.xs },
  jobLabel: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.s },
  queue: { gap: t.space.xs },
  fab: { alignSelf: 'flex-end' },
}))
