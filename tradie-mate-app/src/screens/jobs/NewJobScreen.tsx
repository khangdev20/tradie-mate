import React, { useState } from 'react'
import { KeyboardAvoidingView, Platform, Alert } from 'react-native'
import { Screen, ScreenFooter, NavHeader, TextField, Button } from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'

export function NewJobScreen({ navigation }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()

  const [title, setTitle] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [scheduledAt, setScheduledAt] = useState(new Date().toISOString())
  const [durationMin, setDurationMin] = useState('60')
  const [loading, setLoading] = useState(false)

  const handleSave = async () => {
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
      scheduledAt,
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
      style={{ flex: 1 }}
    >
      <Screen
        scroll
        header={
          <NavHeader
            title="New Job"
            leading="close"
            leadingLabel="Cancel"
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter>
            <Button
              label="Schedule Job"
              onPress={handleSave}
              variant="primary"
              size="lg"
              loading={loading}
            />
          </ScreenFooter>
        }
      >
        <TextField
          label="Job Title"
          placeholder="e.g. Kitchen Sink Leaking Repair"
          value={title}
          onChangeText={setTitle}
          containerStyle={{ marginBottom: 16 }}
        />

        <TextField
          label="Customer Name"
          placeholder="e.g. Sarah Wilson"
          value={customerName}
          onChangeText={setCustomerName}
          autoCapitalize="words"
          containerStyle={{ marginBottom: 16 }}
        />

        <TextField
          label="Customer Phone"
          placeholder="e.g. 0412 345 678"
          value={customerPhone}
          onChangeText={setCustomerPhone}
          keyboardType="phone-pad"
          containerStyle={{ marginBottom: 16 }}
        />

        <TextField
          label="Street Address"
          placeholder="e.g. 45 Bunnings Rd, Fortitude Valley QLD"
          value={address}
          onChangeText={setAddress}
          autoCapitalize="words"
          containerStyle={{ marginBottom: 16 }}
        />

        <TextField
          label="Scheduled Date / Time"
          placeholder="YYYY-MM-DD HH:MM"
          value={scheduledAt}
          onChangeText={setScheduledAt}
          hint="Format: ISO Date String"
          containerStyle={{ marginBottom: 16 }}
        />

        <TextField
          label="Est. Duration (minutes)"
          placeholder="60"
          value={durationMin}
          onChangeText={setDurationMin}
          keyboardType="numeric"
        />
      </Screen>
    </KeyboardAvoidingView>
  )
}