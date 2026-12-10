import React, { useCallback, useEffect, useState } from 'react'
import {
  View,
  ScrollView,
  TextInput,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native'
import { AppText, Button, makeStyles, useTheme, NavHeader } from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'

export function VoiceAgentScreen({ navigation }: any) {
  const { getEntitlement } = useEntitlements()
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isEnabled, setIsEnabled] = useState(false)
  const [callScript, setCallScript] = useState('')
  const [disclosureText, setDisclosureText] = useState('')

  const aiEnabled = getEntitlement('aiVoiceEnabled')

  const loadConfig = useCallback(async () => {
    try {
      const res = await api.get('/voice-agent/config') as any
      const cfg = res?.data
      setIsEnabled(cfg?.isEnabled ?? false)
      setCallScript(cfg?.callScript ?? '')
      setDisclosureText(cfg?.disclosureText ?? '')
    } catch {
      Alert.alert('Error', 'Failed to load voice agent settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  const save = async () => {
    if (!aiEnabled) {
      Alert.alert('Upgrade required', 'AI voice agent is a Team plan add-on.')
      return
    }
    setSaving(true)
    try {
      await api.put('/voice-agent/config', { isEnabled, callScript, disclosureText })
      trackEvent('voice_agent_config_saved')
      Alert.alert('Saved', 'Voice agent settings updated.')
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const header = (
    <NavHeader
      title="AI Voice Agent"
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {header}
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="body" tone="muted" style={styles.subtitle}>
          Configure Vapi to answer calls when you are on the tools. ACMA disclosure is required.
        </AppText>

        <View style={styles.row}>
          <AppText variant="bodyStrong">Enable voice agent</AppText>
          <Switch
            value={isEnabled}
            onValueChange={setIsEnabled}
            trackColor={{ true: colors.accent, false: colors.track }}
            thumbColor={colors.knob}
          />
        </View>

        <AppText variant="bodyStrong" style={styles.label}>Call script</AppText>
        <TextInput
          style={styles.input}
          multiline
          value={callScript}
          onChangeText={setCallScript}
          placeholder="Greeting and intake questions..."
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Call script"
        />

        <AppText variant="bodyStrong" style={styles.label}>Recording disclosure (ACMA)</AppText>
        <TextInput
          style={styles.input}
          multiline
          value={disclosureText}
          onChangeText={setDisclosureText}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Recording disclosure (ACMA)"
        />

        <Button label="Save settings" onPress={save} loading={saving} style={styles.save} />
      </ScrollView>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { padding: t.space.ml },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: t.colors.bg },
  subtitle: { marginVertical: t.space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: t.space.sm },
  label: { marginTop: t.space.sm, marginBottom: t.space.s },
  input: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.control,
    borderWidth: 1,
    borderColor: t.colors.hairlineStrong,
    padding: t.space.sm,
    minHeight: 80,
    textAlignVertical: 'top',
    color: t.colors.text,
    fontSize: 16,
  },
  save: { marginTop: t.space.m },
}))
