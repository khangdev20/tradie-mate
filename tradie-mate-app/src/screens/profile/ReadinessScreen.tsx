import React, { useState } from 'react'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, Card, ListGroup, ListRow, NavHeader, ProgressSegments, Screen, ScreenFooter, StatusText } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Readiness'>

const CHECKLIST = [
  { name: 'ABN', detail: '51 824 753 556', status: 'Checked', state: 'positive' },
  { name: 'GST', detail: 'Registered · 10% on invoices', status: 'Done', state: 'positive' },
  { name: 'Plumbing licence', detail: 'QBCC · to 14 Aug 2027', status: 'Checked', state: 'positive' },
  { name: 'Public liability', detail: '$5M · to 2 Mar 2027', status: 'Checked', state: 'positive' },
  { name: 'White Card', detail: 'to 7 Dec 2026', status: '14 days left', state: 'warning' },
  { name: 'Police check', detail: 'Expired 30 Sep 2026', status: 'Expired', state: 'danger' },
  { name: 'Payout account', detail: 'Where customer payments go', status: 'To do', state: 'todo' },
] as const
const PROGRESS = CHECKLIST.map((item) => item.state)
const READY = `${PROGRESS.filter((state) => state === 'positive').length} of ${CHECKLIST.length} ready`

export function ReadinessScreen({ navigation }: Props) {
  const styles = useStyles()
  const [preview, setPreview] = useState('')
  const previewPoliceCheck = () => setPreview('Police check upload preview')
  const actions = {
    positive: undefined,
    warning: () => setPreview('White Card upload preview'),
    danger: previewPoliceCheck,
    todo: () => navigation.navigate('PayoutSetup'),
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Ready for jobs" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {preview ? <Banner tone="neutral" title={preview} /> : null}
          <Button label="Upload police check" accessibilityHint="Previews uploading a document" onPress={previewPoliceCheck} />
        </ScreenFooter>
      }
    >
      <Card tone="soft" style={styles.checklist}>
        <AppText variant="label" tone="muted">Your checklist</AppText>
        <AppText variant="hero" importantForAccessibility="no" accessibilityElementsHidden>{READY}</AppText>
        <ProgressSegments items={PROGRESS} accessibilityLabel={READY} />
        <AppText variant="label" tone="danger">New jobs are paused until the police check is current.</AppText>
      </Card>
      <ListGroup topDivider={false}>
        {CHECKLIST.map((item, index) => (
          <ListRow
            key={item.name}
            title={item.name}
            subtitle={item.detail}
            value={item.status}
            trailing={<StatusText label={item.status} tone={item.state === 'todo' ? 'neutral' : item.state} />}
            divider={index < CHECKLIST.length - 1}
            onPress={actions[item.state]}
          />
        ))}
      </ListGroup>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.m, paddingVertical: t.space.ml },
  checklist: { gap: t.space.s },
}))
