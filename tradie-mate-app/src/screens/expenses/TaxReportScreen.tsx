import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  EmptyState,
  KeyValue,
  ListGroup,
  NavHeader,
  Screen,
  SectionLabel,
  SegmentedControl,
  makeStyles,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useNetworkState } from '../../hooks/useNetworkState'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'TaxReport'>

type Period = 'month' | 'quarter' | 'year'

type TaxReport = {
  period: string
  from: string
  to: string
  bas: {
    salesInclGstCents: number
    gstCollectedCents: number
    gstOnExpensesCents: number
    basGstToPayCents: number
  } | null
  exclusions: string[]
  empty: boolean
}

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
]

const PERIOD_HEADING: Record<Period, string> = {
  month: 'This month',
  quarter: 'This quarter',
  year: 'Financial year',
}

const OWNER_ONLY = 'Only the business owner can see the tax report.'

/** "1 Oct – 31 Dec 2026" */
function formatRange(from: string, to: string) {
  const start = parseISO(from)
  const end = parseISO(to)
  const sameYear = start.getFullYear() === end.getFullYear()
  return `${format(start, sameYear ? 'd MMM' : 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`
}

/** BAS estimate from Core (ADR-0047 / ADR-0050). Owner only; nothing cached or invented. */
export function TaxReportScreen({ navigation }: Props) {
  const styles = useStyles()
  const role = useActiveRole()
  const { isConnected } = useNetworkState()
  const ownerAllowed = role === 'owner' || role === null
  const [period, setPeriod] = useState<Period>('quarter')
  const [report, setReport] = useState<TaxReport | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')

  const load = useCallback(async () => {
    setState('loading')
    try {
      const res = (await api.get(`/earnings/tax-report?period=${period}`)) as any
      setReport(res.data)
      setState('ready')
    } catch (err: any) {
      setState(err?.status === 403 ? 'forbidden' : 'error')
    }
  }, [period])

  const offline = isConnected === false

  useEffect(() => {
    if (ownerAllowed && !offline) load()
  }, [ownerAllowed, offline, load])

  const header = <NavHeader title="Tax report" onLeadingPress={navigation.goBack} />

  let body: React.ReactNode
  if (!ownerAllowed || state === 'forbidden') {
    body = <EmptyState title="Tax report" message={OWNER_ONLY} icon="lock" />
  } else if (offline) {
    body = <EmptyState title="Connect to see your tax report" message="Figures come straight from your records, so you need a connection." />
  } else if (state === 'loading') {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="Loading tax report" />
      </View>
    )
  } else if (state === 'error' || !report) {
    body = (
      <EmptyState
        title="Couldn’t load the tax report"
        message="Check your connection and try again."
        actionLabel="Try again"
        onActionPress={load}
      />
    )
  } else if (report.empty || !report.bas) {
    body = (
      <EmptyState
        title="No paid invoices or expenses in this period"
        message={formatRange(report.from, report.to)}
      />
    )
  } else {
    // A negative BAS figure is money back from the ATO, never "GST to pay -$89.10" (ADR-0057).
    const toPay = report.bas.basGstToPayCents
    const refund = toPay < 0
    body = (
      <View style={styles.report}>
        <View>
          <AppText variant="label" tone="muted">
            {PERIOD_HEADING[period]}
          </AppText>
          <AppText variant="subtitle" style={styles.range}>
            {formatRange(report.from, report.to)}
          </AppText>
        </View>
        <View>
          <SectionLabel label="GST for your BAS" style={styles.sectionLabel} />
          <ListGroup>
            <KeyValue label="Sales incl. GST" value={formatAUD(report.bas.salesInclGstCents)} />
            <KeyValue label="GST collected" value={formatAUD(report.bas.gstCollectedCents)} />
            <KeyValue label="GST on expenses" value={formatAUD(report.bas.gstOnExpensesCents)} />
            <KeyValue
              label={refund ? 'GST refund (BAS estimate)' : 'GST to pay (BAS estimate)'}
              value={formatAUD(Math.abs(toPay))}
              strong
              divider={false}
            />
          </ListGroup>
        </View>
        {report.exclusions.length > 0 ? (
          <View style={styles.exclusions}>
            <SectionLabel label="Not included" />
            {report.exclusions.map((line) => (
              <AppText key={line} variant="label" tone="muted">
                {`• ${line}`}
              </AppText>
            ))}
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <Screen contentStyle={styles.content} header={header}>
      {ownerAllowed && state !== 'forbidden' ? (
        <SegmentedControl options={PERIODS} value={period} onChange={setPeriod} accessibilityLabel="Report period" />
      ) : null}
      {body}
      <AppText variant="caption" tone="muted" style={styles.note}>
        Guide only, not tax advice. Check figures with your accountant before you lodge.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml, gap: t.space.m },
  centered: { paddingVertical: t.space.xxl, alignItems: 'center' },
  report: { gap: t.space.l },
  range: { marginTop: t.space.xxs },
  sectionLabel: { marginBottom: t.space.xs },
  exclusions: { gap: t.space.xs },
  note: { marginTop: t.space.xs },
}))
