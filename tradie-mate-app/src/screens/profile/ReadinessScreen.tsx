import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, RefreshControl, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Banner,
  Button,
  Card,
  ListGroup,
  ListRow,
  NavHeader,
  ProgressSegments,
  Screen,
  ScreenFooter,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import {
  buildReadinessChecklist,
  type OnboardingStatusPayload,
  type ReadinessItem,
  type TradeDocumentPayload,
} from '../../utils/readiness'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Readiness'>

export function ReadinessScreen({ navigation }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [items, setItems] = useState<ReadinessItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadReadiness = useCallback(async () => {
    try {
      setError(null)
      const [statusRes, docsRes] = await Promise.all([
        api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
        api.get('/documents') as Promise<{ data?: { documents?: TradeDocumentPayload[] } }>,
      ])
      const onboarding = statusRes?.data ?? null
      const docs = docsRes?.data?.documents ?? []
      setItems(buildReadinessChecklist(onboarding, docs))
    } catch (err: any) {
      setError(err?.message || 'Unable to load readiness checklist.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadReadiness()
  }, [loadReadiness])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    loadReadiness()
  }, [loadReadiness])

  const readyCount = items.filter((item) => item.state === 'positive').length
  const totalCount = items.length
  const readyText = totalCount > 0 ? `${readyCount} of ${totalCount} ready` : 'Checking status'
  const progress = items.map((item) => item.state)

  const urgentItem =
    items.find((item) => item.state === 'danger') ??
    items.find((item) => item.state === 'todo' && item.route === 'Documents') ??
    items.find((item) => item.state === 'warning' && item.route === 'Documents')

  const header = <NavHeader title="Ready for jobs" onLeadingPress={navigation.goBack} />

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
      footer={
        <ScreenFooter divider>
          {urgentItem ? (
            <Button
              label={`Upload ${urgentItem.name.toLowerCase()}`}
              onPress={() => navigation.navigate('Documents')}
            />
          ) : (
            <Button
              label="Manage payouts"
              variant="secondary"
              onPress={() => navigation.navigate('PayoutSetup')}
            />
          )}
        </ScreenFooter>
      }
    >
      {error ? (
        <Banner tone="danger" title={error} onPress={loadReadiness} accessibilityHint="Tap to retry" />
      ) : null}

      {items.length > 0 ? (
        <>
          <Card tone="soft" style={styles.checklist}>
            <AppText variant="label" tone="muted">
              Your checklist
            </AppText>
            <AppText variant="hero" importantForAccessibility="no" accessibilityElementsHidden>
              {readyText}
            </AppText>
            <ProgressSegments items={progress} accessibilityLabel={readyText} />
            {urgentItem ? (
              <AppText variant="label" tone={urgentItem.state === 'danger' ? 'danger' : 'muted'}>
                {urgentItem.state === 'danger'
                  ? `Renew your ${urgentItem.name.toLowerCase()} to stay ready for jobs.`
                  : `Upload your ${urgentItem.name.toLowerCase()} to complete your profile.`}
              </AppText>
            ) : (
              <AppText variant="label" tone="muted">
                All required trade checks are up to date.
              </AppText>
            )}
          </Card>

          <ListGroup topDivider={false}>
            {items.map((item, index) => (
              <ListRow
                key={item.key}
                title={item.name}
                subtitle={item.detail}
                trailing={
                  <StatusText
                    label={item.status}
                    tone={item.state === 'todo' ? 'neutral' : item.state}
                  />
                }
                divider={index < items.length - 1}
                onPress={item.route ? () => navigation.navigate(item.route!) : undefined}
              />
            ))}
          </ListGroup>
        </>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    gap: t.space.m,
    paddingVertical: t.space.ml,
  },
  checklist: {
    gap: t.space.s,
  },
}))
