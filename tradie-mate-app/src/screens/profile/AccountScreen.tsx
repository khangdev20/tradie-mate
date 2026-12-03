import React, { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { AppTabParamList, ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Avatar, Banner, Button, Card, Icon, IconButton, LargeTitle, ListGroup, ListRow, Screen, ScreenFooter, StatusDot, type IconName } from '@tradiemate/ui-native'
import { makeStyles, useTheme } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Account'>

const ACCOUNT = {
  name: 'Dave Mitchell',
  readiness: 'Plumber · 4 of 7 ready for jobs',
  customers: '38 customers · 12 on the app',
  contact: '+61 412 345 678\ndave@davesplumbing.com.au',
  business: "Dave's Plumbing\nABN 51 824 753 556",
  serviceArea: 'Brisbane · 25 km',
}
const TILES: { label: string; icon: IconName; route: 'Documents' | 'Earnings' | 'Expenses' | 'Settings' }[] = [
  { label: 'Documents', icon: 'document', route: 'Documents' },
  { label: 'Earnings', icon: 'chart', route: 'Earnings' },
  { label: 'Expenses', icon: 'receipt', route: 'Expenses' },
  { label: 'Settings', icon: 'settings', route: 'Settings' },
]

export function AccountScreen({ navigation }: Props) {
  const styles = useStyles()
  const { space, size } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const twoColumns = width < 2 * size.screenPadding + 4 * 78 + 3 * space.s || fontScale > 1.15
  const [preview, setPreview] = useState('')
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabParamList>>()

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      footer={preview ? (
        <ScreenFooter divider>
          <Banner tone="neutral" title={`${preview} preview`} />
          <Button label="Dismiss" variant="text" size="sm" onPress={() => setPreview('')} />
        </ScreenFooter>
      ) : undefined}
    >
      <IconButton icon="chevronLeft" accessibilityLabel="Back" onPress={navigation.goBack} />
      <View>
        <LargeTitle title={ACCOUNT.name} right={<Avatar name={ACCOUNT.name} size={52} />} />
        <ListRow
          title={ACCOUNT.readiness}
          leading={<StatusDot tone="warning" />}
          chevron
          divider={false}
          accessibilityHint="Opens the readiness checklist"
          onPress={() => navigation.navigate('Readiness')}
        />
      </View>
      <View style={styles.tiles}>
        {TILES.map((tile) => (
          <Card
            key={tile.label}
            padding="sm"
            style={[styles.tile, twoColumns && styles.half]}
            accessibilityLabel={tile.label}
            onPress={() => navigation.navigate(tile.route)}
          >
            <Icon name={tile.icon} />
            <AppText variant="caption" align="center" weight="500">{tile.label}</AppText>
          </Card>
        ))}
      </View>
      <View style={styles.info}>
        <AppText variant="label" tone="muted">Account info</AppText>
        <ListGroup>
          <ListRow title="Customers" subtitle={ACCOUNT.customers} chevron onPress={() => setPreview('Customers')} />
          <ListRow title="Get paid" subtitle="Bank and payouts" chevron onPress={() => navigation.navigate('PayoutSetup')} />
          <ListRow title="Public profile" subtitle="What customers see when they find you" chevron onPress={() => setPreview('Public profile')} />
          <ListRow title="Your website" subtitle="Your own look and web address" chevron onPress={() => navigation.navigate('Website')} />
          <ListRow title="Contact" subtitle={ACCOUNT.contact} />
          <ListRow title="Business" subtitle={ACCOUNT.business} />
          <ListRow title="Deadlines" subtitle="BAS due 28 Feb" chevron onPress={() => tabs?.navigate('Jobs', { screen: 'Deadlines', initial: false })} />
          <ListRow title="Service area" subtitle={ACCOUNT.serviceArea} divider={false} />
        </ListGroup>
      </View>
      <Button label="Sign out" icon="logOut" variant="text" size="sm" accessibilityHint="Previews signing out" onPress={() => setPreview('Sign out')} />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.m, paddingBottom: t.space.ml },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  tile: { flexBasis: 0, flexGrow: 1, minWidth: t.size.touch, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: t.space.s, paddingHorizontal: t.space.xs },
  half: { flexBasis: '46%' },
  info: { gap: t.space.xs, marginTop: t.space.s },
}))
