import React from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, HeroValue, KeyValue, ListGroup, NavHeader, Screen, ScreenFooter } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'CashPaid'>

const PAYMENT = {
  job: 'Sarah Kowalski · Blocked drain, Kitchen',
  received: '$286.00',
  gst: '$26.00',
  fee: '$0.00',
  countedIn: 'Earnings and tax report',
  receipt: 'Receipt sent to Sarah by text.',
}

export function CashPaidScreen({ navigation }: Props) {
  const styles = useStyles()
  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={<NavHeader title="Collect payment" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <AppText variant="caption" tone="muted">Paid invoices can't be edited. Fix a mistake with a credit note.</AppText>
          <Button label="Done" onPress={navigation.goBack} />
        </ScreenFooter>
      }
    >
      <View style={styles.payment}>
        <HeroValue label={PAYMENT.job} value={PAYMENT.received} size="display" />
      </View>
      <Banner tone="positive" title="Paid in cash" message={PAYMENT.receipt} icon="checkCircle" />
      <ListGroup>
        <KeyValue label="Cash received" value={PAYMENT.received} />
        <KeyValue label="GST included" value={PAYMENT.gst} />
        <KeyValue label="Card fee" value={PAYMENT.fee} valueTone="accent" />
        <KeyValue label="Counted in" value={PAYMENT.countedIn} divider={false} />
      </ListGroup>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.l, gap: t.space.ml },
  payment: { paddingBottom: t.space.xs },
}))
