import React, { useState } from 'react'
import { KeyboardAvoidingView, Platform, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Avatar, Button, EmptyState, FieldRow, KeyValue, ListRow, NavHeader, Screen, SectionLabel, TextField, type TextFieldProps } from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles } from '@tradiemate/ui-native'
import { formatAEST } from '../../utils/dates'
import { formatAUD } from '../../utils/gst'
import { customerKeys, type CustomerDetails } from './customerTypes'

type Props = NativeStackScreenProps<ProfileStackParamList, 'CustomerDetail'>
type CustomerRecord = Omit<CustomerDetails, 'jobs'>
type Field = 'name' | 'phone' | 'email' | 'address' | 'suburb' | 'state' | 'postcode' | 'notes'
type CustomerChanges = Partial<Pick<CustomerRecord, Field>>

const FIELDS: Array<{ field: Field; label: string; input?: Partial<TextFieldProps> }> = [
  { field: 'name', label: 'Name' },
  { field: 'phone', label: 'Phone', input: { keyboardType: 'phone-pad', maxLength: 20 } },
  { field: 'email', label: 'Email', input: { keyboardType: 'email-address', autoCapitalize: 'none', maxLength: 255 } },
  { field: 'address', label: 'Street address' },
  { field: 'suburb', label: 'Suburb' },
  { field: 'state', label: 'State', input: { autoCapitalize: 'characters', maxLength: 3 } },
  { field: 'postcode', label: 'Postcode', input: { keyboardType: 'number-pad', maxLength: 4 } },
  { field: 'notes', label: 'Notes', input: { multiline: true, numberOfLines: 3 } },
]

function CustomerForm({ customer, saving, error, onSave, onCancel }: {
  customer?: CustomerRecord
  saving: boolean
  error?: string
  onSave: (changes: CustomerChanges) => void
  onCancel: () => void
}) {
  const styles = useStyles()
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({})
  const name = (draft.name ?? customer?.name ?? '').trim()
  const phone = (draft.phone ?? customer?.phone ?? '').trim()

  function submit() {
    if (!customer) {
      onSave({ ...draft, name, phone })
      return
    }

    const changes: CustomerChanges = {}
    for (const { field } of FIELDS) {
      const value = field === 'notes' ? draft[field] : draft[field]?.trim()
      const previous = field === 'notes' ? customer[field] : customer[field]?.trim()
      if (value === undefined || value === (previous ?? '')) continue
      if (field === 'name' || field === 'phone') {
        changes[field] = value
      } else {
        changes[field] = value.trim() ? value : null
      }
    }
    if (Object.keys(changes).length) onSave(changes)
    else onCancel()
  }

  return (
    <View style={styles.form}>
      {FIELDS.map(({ field, label, input }) => (
        <TextField
          key={field}
          label={field === 'name' || field === 'phone' ? `${label} (required)` : label}
          value={draft[field] ?? customer?.[field] ?? ''}
          onChangeText={(value) => setDraft((previous) => ({ ...previous, [field]: value }))}
          editable={!saving}
          {...input}
        />
      ))}
      {error ? <AppText variant="label" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</AppText> : null}
      <Button label="Save customer" loading={saving} disabled={!name || !phone} onPress={submit} />
      <Button label="Cancel" variant="text" disabled={saving} onPress={onCancel} fullWidth />
    </View>
  )
}

export function CustomerDetailScreen({ navigation, route }: Props) {
  const styles = useStyles()
  const customerId = route.params?.customerId
  const tradieId = useAuthStore((state) => state.tradieId)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const detailKey = customerKeys.detail(tradieId, customerId)
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: async ({ signal }) => {
      const response = await api.get<unknown, { data: CustomerDetails }>(`/customers/${customerId}`, { signal })
      return response.data
    },
    enabled: !!customerId,
    staleTime: 30_000,
  })

  const save = useMutation({
    mutationFn: async (changes: CustomerChanges) => {
      const response = customerId
        ? await api.patch<unknown, { data: CustomerRecord }>(`/customers/${customerId}`, changes)
        : await api.post<unknown, { data: CustomerRecord }>('/customers', changes)
      return response.data
    },
    onSuccess: async (saved) => {
      if (customerId) await queryClient.cancelQueries({ queryKey: detailKey, exact: true })
      queryClient.setQueryData<CustomerDetails>(customerKeys.detail(tradieId, saved.id), (previous) => ({
        ...saved,
        jobs: previous?.jobs ?? [],
      }))
      queryClient.invalidateQueries({ queryKey: customerKeys.lists(tradieId) })
    },
  })

  const customer = detail.data
  const isNew = !customerId
  const back = () => {
    if (editing) {
      if (!save.isPending) {
        save.reset()
        setEditing(false)
      }
    } else {
      navigation.goBack()
    }
  }

  const showForm = isNew || editing

  return (
    <KeyboardAvoidingView style={styles.root} enabled={showForm} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        key={showForm ? 'form' : 'details'}
        scroll
        contentStyle={styles.content}
        header={
          <NavHeader
            title={isNew ? 'Add customer' : editing ? 'Edit customer' : 'Customer details'}
            leadingLabel={editing ? 'Cancel editing' : 'Back to Customers'}
            onLeadingPress={back}
            actionLabel={customer && !editing ? 'Edit' : undefined}
            onActionPress={() => setEditing(true)}
          />
        }
      >
        {showForm ? (
          <CustomerForm
            customer={customer}
            saving={save.isPending}
            error={save.error?.message}
            onCancel={back}
            onSave={(changes) => save.mutate(changes, {
              onSuccess: (saved) => {
                if (isNew) navigation.replace('CustomerDetail', { customerId: saved.id })
                else setEditing(false)
              },
            })}
          />
        ) : customer ? (
          <>
            <ListRow title={customer.name} leading={<Avatar name={customer.name} size={52} tone="strong" />} emphasis divider={false} />
            <SectionLabel label="Contact" />
            <FieldRow label="Phone" value={customer.phone} />
            <FieldRow label="Email" value={customer.email ?? undefined} placeholder="No email" />
            <FieldRow
              label="Address"
              value={[customer.address, [customer.suburb, customer.state, customer.postcode].filter(Boolean).join(' ')].filter(Boolean).join('\n')}
              placeholder="No address"
            />
            <FieldRow label="Notes" value={customer.notes ?? undefined} placeholder="No notes" />
            <SectionLabel label="Job history" style={styles.section} />
            <KeyValue label="Total paid" value={formatAUD(customer.totalSpentCents)} strong />
            {customer.jobs.length ? customer.jobs.map((job) => (
              <ListRow
                key={job.id}
                title={job.title}
                subtitle={formatAEST(new Date(job.completedAt ?? job.scheduledAt ?? job.createdAt), 'd MMM yyyy')}
                value={job.status.toLowerCase().replace(/_/g, ' ')}
                valueTone="muted"
              />
            )) : <EmptyState title="No jobs yet" />}
          </>
        ) : detail.isError ? (
          <EmptyState title="Could not load customer" actionLabel="Try again" onActionPress={() => detail.refetch()} />
        ) : <EmptyState title="Loading customer…" />}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  content: { paddingVertical: t.space.sm },
  form: { gap: t.space.m },
  section: { marginTop: t.space.m },
}))
