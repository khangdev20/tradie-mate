import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, Card, HeroValue, KeyValue, ListGroup, NavHeader, Screen, ScreenFooter } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'TaxReport'>

const YEAR = {
  dates: '1 Jul 2025 to 30 Jun 2026',
  profit: '$33,590',
  jobs: '214',
  sales: '$47,850',
  expenses: '$14,260',
  gstCollected: '$4,785',
  gstPurchases: '$1,426',
  gstPayable: '$3,359',
}

export function TaxReportScreen({ navigation }: Props) {
  const styles = useStyles()
  const [preview, setPreview] = useState('')

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Tax report" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          {preview ? <Banner tone="neutral" title={preview} /> : null}
          <View style={styles.actions}>
            <Button
              label="Share"
              variant="secondary"
              fullWidth={false}
              style={styles.action}
              accessibilityHint="Previews exporting this report"
              onPress={() => setPreview('Report sharing preview')}
            />
            <Button
              label="Send to Xero"
              fullWidth={false}
              style={styles.action}
              accessibilityHint="Previews sending this report to Xero"
              onPress={() => setPreview('Xero export preview')}
            />
          </View>
        </ScreenFooter>
      }
    >
      <View style={styles.section}>
        <AppText variant="label" tone="muted" weight="500">Financial year</AppText>
        <AppText variant="subtitle">{YEAR.dates}</AppText>
      </View>
      <Card tone="soft">
        <HeroValue label="Profit before tax (estimate)" value={YEAR.profit} delta="Sales minus expenses, both without GST" deltaTone="muted" />
      </Card>
      <View style={styles.section}>
        <AppText variant="label" tone="muted" weight="500">Income and expenses</AppText>
        <ListGroup>
          <KeyValue label="Jobs completed" value={YEAR.jobs} />
          <KeyValue label="Sales (ex GST)" value={YEAR.sales} />
          <KeyValue label="Expenses (ex GST)" value={YEAR.expenses} divider={false} />
        </ListGroup>
      </View>
      <View style={styles.section}>
        <AppText variant="label" tone="muted" weight="500">GST for your BAS</AppText>
        <ListGroup>
          <KeyValue label="GST collected" value={YEAR.gstCollected} />
          <KeyValue label="GST on purchases" value={YEAR.gstPurchases} />
          <KeyValue label="GST to pay the ATO" value={YEAR.gstPayable} strong divider={false} />
        </ListGroup>
      </View>
      <AppText variant="caption" tone="muted">
        An estimate from your invoices and receipts. It is not tax advice, so check it with your accountant.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.ml, paddingVertical: t.space.ml },
  section: { gap: t.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  action: { flexGrow: 1 },
}))
