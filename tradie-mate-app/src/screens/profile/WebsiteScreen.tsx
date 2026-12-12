import React, { useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Banner,
  Button,
  Card,
  Icon,
  IconButton,
  ListGroup,
  ListRow,
  Screen,
  ScreenFooter,
} from '@tradiemate/ui-native'
import { makeStyles, useTheme } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Website'>

const DOMAIN = 'davesplumbing.com.au'
const BENEFITS = [
  { title: 'Your look', detail: 'Pick a style, then edit the words and photos.' },
  { title: 'Your web address', detail: `Use ${DOMAIN}, not our link.` },
  { title: 'Bookings and payments as now', detail: 'Customers book and pay you from your site.' },
]

export function WebsiteScreen({ navigation }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [previewed, setPreviewed] = useState(false)

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      footer={
        <ScreenFooter divider>
          {previewed ? <Banner tone="positive" title="Website setup preview" /> : null}
          <View style={styles.priceRow}>
            <AppText variant="body" tone="muted">Website add-on</AppText>
            <AppText variant="navTitle">$15 a month</AppText>
          </View>
          <AppText variant="caption" tone="muted">
            GST included. Cancel any time. Your free profile stays.
          </AppText>
          <Button
            label="Set up my website"
            accessibilityHint="Previews setting up a website add-on"
            onPress={() => setPreviewed(true)}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.backRow}>
        <IconButton icon="chevronLeft" accessibilityLabel="Back to profile" onPress={navigation.goBack} />
        <AppText variant="bodySm" tone="muted">Profile</AppText>
      </View>

      <View style={styles.intro}>
        <AppText variant="title" accessibilityRole="header">Your own website</AppText>
        <AppText tone="muted" style={styles.introText}>
          You already have a free profile page. Add a website if you want your own look and your own web address.
        </AppText>
      </View>

      <Card padding="sm" style={styles.previewCard}>
        <View
          style={styles.browser}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Preview of ${DOMAIN}: Dave's Plumbing, hot water, drains and bathrooms in Brisbane`}
        >
          <View style={styles.browserBar}>
            <View style={[styles.windowDot, { backgroundColor: colors.hairlineStrong }]} />
            <View style={[styles.windowDot, { backgroundColor: colors.hairlineStrong }]} />
            <View style={[styles.windowDot, { backgroundColor: colors.hairlineStrong }]} />
            <View style={styles.urlPill}>
              <AppText variant="micro" tone="muted" weight="400">{DOMAIN}</AppText>
            </View>
          </View>
          <View style={styles.browserBody}>
            <View style={styles.brandRow}>
              <AppText variant="micro" weight="600">Dave's Plumbing</AppText>
              <View style={[styles.brandMark, { backgroundColor: colors.accent }]} />
            </View>
            <AppText variant="headline" style={styles.previewTitle}>
              Hot water, drains and bathrooms in Brisbane
            </AppText>
            <View style={styles.previewActions}>
              <View style={[styles.previewCta, { backgroundColor: colors.accent }]} />
              <View style={[styles.previewCtaSecondary, { backgroundColor: colors.fillButton }]} />
            </View>
          </View>
        </View>
      </Card>

      <ListGroup>
        {BENEFITS.map((benefit, index) => (
          <ListRow
            key={benefit.title}
            leading={<Icon name="check" color={colors.accentText} />}
            title={benefit.title}
            subtitle={benefit.detail}
            size="lg"
            divider={index < BENEFITS.length - 1}
          />
        ))}
      </ListGroup>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.sm, paddingBottom: t.space.xl, gap: t.space.m },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, marginLeft: -t.space.sm },
  intro: { gap: t.space.s },
  introText: { marginTop: -t.space.xs },
  previewCard: { backgroundColor: t.colors.fill },
  browser: { backgroundColor: t.colors.surface, borderRadius: t.radius.segment, overflow: 'hidden' },
  browserBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: t.space.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  windowDot: { width: 6, height: 6, borderRadius: 3 },
  urlPill: {
    flex: 1,
    marginLeft: 6,
    height: 20,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: t.colors.fill,
  },
  browserBody: { padding: t.space.m, paddingBottom: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandMark: { width: 54, height: 18, borderRadius: 6 },
  previewTitle: { marginTop: t.space.m, maxWidth: 230 },
  previewActions: { flexDirection: 'row', gap: t.space.s, marginTop: t.space.sm },
  previewCta: { width: 84, height: 26, borderRadius: 8 },
  previewCtaSecondary: { width: 64, height: 26, borderRadius: 8 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
}))
