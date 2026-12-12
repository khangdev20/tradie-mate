import React, { useState } from 'react'
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native'
import {
  Button,
  EmptyState,
  TextField,
  makeStyles,
  NavHeader,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'
import { DateTimeField } from '../../components/shared/DateTimeField'
import { nextHalfHour } from '../../utils/when'

export function QuickJobScreen({ navigation }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const styles = useStyles()

  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => nextHalfHour())
  const [loading, setLoading] = useState(false)

  const handleSave = async () => {
    trackEvent('quick_job_started')

    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      Alert.alert('Fields Required', 'Customer name, phone, and address are required.')
      return
    }

    if (isLimitReached('jobsCreated', 'maxJobsPerMonth')) {
      Alert.alert('Limit Reached', 'You have reached your monthly job limit. Upgrade in Profile.')
      return
    }

    const payload = {
      title: `Job for ${customerName.trim()}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      scheduledAt: scheduledAt.toISOString(),
      estimatedDurationMin: 60,
      source: 'MANUAL',
    }

    if (!isConnected) {
      addToQueue('CREATE_JOB', payload)
      trackEvent('quick_job_completed', { offline: true })
      Alert.alert('Offline Mode', 'Quick job saved locally. It will sync when you reconnect.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ])
      return
    }

    try {
      setLoading(true)
      const res = (await api.post('/jobs', payload)) as any
      if (res?.success) {
        trackEvent('job_created', { source: 'quick_job' })
        trackEvent('quick_job_completed')
        Alert.alert('Success', 'Quick job added.', [{ text: 'OK', onPress: () => navigation.goBack() }])
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error.message || 'Unable to create job.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <NavHeader
          title="Quick Job"
          leading="close"
          leadingLabel="Cancel"
          onLeadingPress={() => navigation.goBack()}
        />

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <EmptyState
            icon="briefcase"
            title="Add today's first job"
            message="Only the essentials — name, phone, address, and time."
          />

          <TextField
            label="Customer Name"
            placeholder="e.g. Sarah Wilson"
            value={customerName}
            onChangeText={setCustomerName}
            autoCapitalize="words"
          />

          <TextField
            label="Customer Phone"
            placeholder="e.g. 0412 345 678"
            value={customerPhone}
            onChangeText={setCustomerPhone}
            keyboardType="phone-pad"
          />

          <TextField
            label="Street Address"
            placeholder="e.g. 45 Bunnings Rd, Fortitude Valley QLD"
            value={address}
            onChangeText={setAddress}
            autoCapitalize="words"
          />

          <DateTimeField label="When" value={scheduledAt} onChange={setScheduledAt} />

          <Button
            label="Add Quick Job"
            onPress={handleSave}
            variant="primary"
            size="lg"
            loading={loading}
            style={styles.saveButton}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  scrollContent: {
    padding: t.space.l,
  },
  saveButton: {
    marginTop: t.space.l,
  },
}))
