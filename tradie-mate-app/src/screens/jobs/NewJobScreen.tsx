import React, { useState } from 'react'
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import {
  AppText,
  Button,
  FieldRow,
  NavHeader,
  Screen,
  ScreenFooter,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'
import { formatWhen, nextHalfHour } from '../../utils/when'

interface FlatFieldProps {
  /** Visible label above the value, also the spoken name of the input */
  label: string
  value: string
  onChangeText: (text: string) => void
  placeholder?: string
  keyboardType?: KeyboardTypeOptions
  autoCapitalize?: TextInputProps['autoCapitalize']
  /** Text after the input, e.g. "min" */
  suffix?: string
  divider?: boolean
}

/** NewJob.dc.html form row: label above an inline value, hairline below. */
function FlatField({ label, value, onChangeText, placeholder, keyboardType, autoCapitalize, suffix, divider = true }: FlatFieldProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  return (
    <View style={[styles.row, divider && styles.divider, focused && styles.focused]}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSubtle}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.input}
        />
        {suffix ? (
          <AppText variant="bodySm" tone="muted">
            {suffix}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

export function NewJobScreen({ navigation }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const { colors, scheme } = useTheme()
  const styles = useStyles()

  const [title, setTitle] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => nextHalfHour())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [durationMin, setDurationMin] = useState('60')
  const [loading, setLoading] = useState(false)

  // Same picker as DateTimeField (ADR-0049 A4), laid out as the board's stacked "When" row.
  const pickWhen = () => {
    Keyboard.dismiss()
    if (Platform.OS !== 'android') {
      setPickerOpen((current) => !current)
      return
    }
    // Android has no combined picker: ask for the day, then the time.
    DateTimePickerAndroid.open({
      value: scheduledAt,
      mode: 'date',
      onValueChange: (_, day) =>
        DateTimePickerAndroid.open({ value: day, mode: 'time', onValueChange: (__, time) => setScheduledAt(time) }),
    })
  }

  const handleSave = async () => {
    if (loading) return
    if (!title.trim() || !customerName.trim() || !customerPhone.trim() || !address.trim()) {
      Alert.alert('Fields Required', 'Please enter all details.')
      return
    }

    // 1. Check entitlements
    if (isLimitReached('jobsCreated', 'maxJobsPerMonth')) {
      Alert.alert(
        'Limit Reached',
        'You have reached your monthly job limit. Please upgrade your plan in the profile tab.',
        [
          { text: 'Upgrade', onPress: () => navigation.navigate('Profile') },
          { text: 'Cancel', style: 'cancel' }
        ]
      )
      return
    }

    const payload = {
      title: title.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      scheduledAt: scheduledAt.toISOString(),
      estimatedDurationMin: parseInt(durationMin, 10) || 60,
      source: 'MANUAL',
    }

    // 2. Offline Mode Save
    if (!isConnected) {
      addToQueue('CREATE_JOB', payload)
      Alert.alert(
        'Offline Mode',
        'Job saved locally and queued. It will sync automatically when network returns.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      )
      return
    }

    try {
      setLoading(true)

      // 3. Geocode lookup validation
      let geocodeConfidence = 100
      try {
        const geoRes = await api.post('/maps/geocode', { address: address.trim() }) as any
        if (geoRes && geoRes.success) {
          geocodeConfidence = geoRes.data.confidence
        }
      } catch (err) {
        console.warn('Geocoding check failed:', err)
      }

      if (geocodeConfidence < 80) {
        Alert.alert(
          'Ambiguous Address',
          'We couldn\'t find a precise match for this address on Mapbox. Do you want to proceed anyway?',
          [
            { text: 'Edit Address', style: 'cancel' },
            {
              text: 'Save Anyway',
              onPress: () => submitJob(payload)
            }
          ]
        )
      } else {
        await submitJob(payload)
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error.message || 'Unable to create job.')
    } finally {
      setLoading(false)
    }
  }

  const submitJob = async (jobPayload: any) => {
    const res = await api.post('/jobs', jobPayload) as any
    if (res && res.success) {
      trackEvent('job_created', { source: 'manual' })
      Alert.alert('Success', 'Job scheduled successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() }
      ])
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <Screen
        scroll
        contentStyle={styles.content}
        header={
          <NavHeader
            title="New job"
            leading="close"
            leadingLabel="Cancel"
            onLeadingPress={() => navigation.goBack()}
            actionLabel="Save"
            onActionPress={handleSave}
          />
        }
        footer={
          <ScreenFooter divider>
            <Button
              label="Save job"
              onPress={handleSave}
              variant="primary"
              size="lg"
              loading={loading}
            />
          </ScreenFooter>
        }
      >
        <FlatField
          label="Customer"
          placeholder="Customer name"
          value={customerName}
          onChangeText={setCustomerName}
          autoCapitalize="words"
        />
        <FlatField
          label="Phone"
          placeholder="0412 345 678"
          value={customerPhone}
          onChangeText={setCustomerPhone}
          keyboardType="phone-pad"
        />
        <FlatField
          label="Job"
          placeholder="What needs doing?"
          value={title}
          onChangeText={setTitle}
        />
        <FlatField
          label="Address"
          placeholder="Street, suburb"
          value={address}
          onChangeText={setAddress}
          autoCapitalize="words"
        />
        <FieldRow
          label="When"
          value={formatWhen(scheduledAt)}
          accessibilityHint="Opens date and time picker"
          onPress={pickWhen}
          divider={!pickerOpen}
        />
        {pickerOpen ? (
          <View style={styles.divider}>
            <DateTimePicker
              value={scheduledAt}
              mode="datetime"
              display="inline"
              minuteInterval={5}
              themeVariant={scheme}
              accentColor={colors.accent}
              onValueChange={(_, next) => setScheduledAt(next)}
            />
          </View>
        ) : null}
        <FlatField
          label="Est. duration"
          placeholder="60"
          value={durationMin}
          onChangeText={setDurationMin}
          keyboardType="numeric"
          suffix="min"
          divider={false}
        />
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  content: { paddingTop: t.space.s, paddingBottom: t.space.l },
  // NewJob.dc.html .row: 16px vertical padding, 1px hairline below.
  row: { paddingTop: t.space.m, paddingBottom: t.space.s },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  // Visible focus for the flat rows (design-rules textField: focus uses cta).
  focused: { borderBottomWidth: 1.5, borderBottomColor: t.colors.accent },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  input: {
    flex: 1,
    minHeight: t.size.touch,
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontSize: t.type.bodyStrong.fontSize,
    fontWeight: t.type.bodyStrong.fontWeight,
    color: t.colors.text,
  },
}))
