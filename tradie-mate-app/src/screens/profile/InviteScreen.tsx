import React, { useState } from 'react'
import { FlatList } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, NavHeader, Screen, ScreenFooter, SelectableRow } from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Invite'>

const CONTACTS = [
  { name: 'Sarah Kowalski', detail: 'Paddington · 4 jobs' },
  { name: 'Mark Dunn', detail: 'Toowong · 2 jobs' },
  { name: 'Priya Nair', detail: 'Indooroopilly · 3 jobs' },
  { name: 'Tom Bell', detail: 'Milton · 1 job' },
  { name: 'Linda Park', detail: 'Taringa · 5 jobs' },
  { name: 'Chris Yu', detail: 'Kenmore · 2 jobs' },
]

export function InviteScreen({ navigation }: Props) {
  const styles = useStyles()
  const [selected, setSelected] = useState(() => CONTACTS.slice(0, 2).map((contact) => contact.name))
  const [previewed, setPreviewed] = useState(false)
  const firstName = CONTACTS.find((contact) => selected.includes(contact.name))?.name.split(' ')[0] ?? 'there'
  const recipients = `${selected.length} ${selected.length === 1 ? 'customer' : 'customers'}`

  return (
    <Screen
      header={<NavHeader title="Invite customers" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <AppText variant="caption" tone="muted">
            {`Message preview: "Hi ${firstName}, it's Dave. You can see your quotes and invoices, and book me again, here: tradiemate.com.au/j/dave"`}
          </AppText>
          {previewed ? <Banner tone="positive" title={`Invites previewed for ${recipients}`} /> : null}
          <Button
            label={selected.length ? `Send to ${recipients}` : 'Select customers'}
            disabled={!selected.length}
            accessibilityHint="Previews the invitation without sending a message"
            onPress={() => setPreviewed(true)}
          />
        </ScreenFooter>
      }
    >
      <FlatList
        data={CONTACTS}
        keyExtractor={(contact) => contact.name}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <AppText tone="muted" style={styles.intro}>
            They get a text with a link. No download needed, they can use the website or the app.
          </AppText>
        }
        renderItem={({ item, index }) => (
          <SelectableRow
            title={item.name}
            subtitle={item.detail}
            selected={selected.includes(item.name)}
            divider={index < CONTACTS.length - 1}
            onToggle={() => {
              setPreviewed(false)
              setSelected((current) => current.includes(item.name)
                ? current.filter((name) => name !== item.name)
                : [...current, item.name])
            }}
          />
        )}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.ml },
  intro: { marginBottom: t.space.sm },
}))
