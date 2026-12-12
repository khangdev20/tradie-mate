import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Modal, RefreshControl, View } from 'react-native'
import {
  AppText,
  Avatar,
  Button,
  EmptyState,
  ListRow,
  NavHeader,
  Screen,
  StatusText,
  TextField,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface TeamMember {
  memberId: string
  tradieId: string
  role: 'OWNER' | 'ADMIN' | 'MEMBER'
  joinedAt: string
  firstName?: string
  lastName?: string
  phone?: string
  tradeType?: string
  avatarUrl?: string
  isActive?: boolean
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
}

const TRADE_TYPE_LABELS: Record<string, string> = {
  PLUMBER: 'Plumber',
  ELECTRICIAN: 'Electrician',
  CARPENTER: 'Carpenter',
  HVAC: 'HVAC',
  PAINTER: 'Painter',
  TILER: 'Tiler',
  ROOFER: 'Roofer',
  OTHER: 'Tradie',
}

export function TeamScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [inviteModal, setInviteModal] = useState(false)
  const [phone, setPhone] = useState('')
  const [inviting, setInviting] = useState(false)

  const fetchMembers = useCallback(async () => {
    try {
      const res = await api.get('/admin/members')
      setMembers(res.data?.members ?? [])
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to load team members.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchMembers()
  }, [fetchMembers])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchMembers()
  }, [fetchMembers])

  const sendInvite = useCallback(async () => {
    if (!phone.trim()) {
      Alert.alert('Error', 'Please enter a phone number.')
      return
    }
    try {
      setInviting(true)
      await api.post('/admin/members/invite', { phone: phone.trim() })
      Alert.alert('Invite Sent', `An SMS invite has been sent to ${phone}.`)
      setPhone('')
      setInviteModal(false)
      fetchMembers()
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to send invite.')
    } finally {
      setInviting(false)
    }
  }, [phone, fetchMembers])

  const header = (
    <NavHeader
      title="Team"
      onLeadingPress={() => navigation.goBack()}
      actionLabel="Invite"
      onActionPress={() => setInviteModal(true)}
    />
  )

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
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      {members.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="user"
            title="No Team Members"
            message="Invite other tradies to join your team. Assign jobs and manage work together."
            actionLabel="Invite team member"
            onActionPress={() => setInviteModal(true)}
          />
        </View>
      ) : (
        <View style={styles.list}>
          {members.map((item, idx) => {
            const fullName = [item.firstName, item.lastName].filter(Boolean).join(' ') || 'Team Member'
            const trade = item.tradeType ? TRADE_TYPE_LABELS[item.tradeType] || item.tradeType : 'Tradie'
            const roleLabel = ROLE_LABELS[item.role] || item.role
            const subtitle = [trade, item.phone].filter(Boolean).join(' · ')
            return (
              <ListRow
                key={item.memberId}
                leading={<Avatar name={fullName} size={44} />}
                title={fullName}
                subtitle={subtitle}
                trailing={
                  <StatusText
                    label={roleLabel}
                    tone={item.role === 'OWNER' ? 'positive' : item.isActive === false ? 'danger' : 'neutral'}
                  />
                }
                divider={idx < members.length - 1}
              />
            )
          })}
        </View>
      )}

      <Modal
        visible={inviteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <AppText variant="subtitle" accessibilityRole="header">
              Invite Team Member
            </AppText>
            <AppText variant="label" tone="muted" style={styles.modalSubtitle}>
              Enter the phone number of the tradie you'd like to invite. They'll receive an SMS.
            </AppText>
            <TextField
              label="Phone number"
              placeholder="+61 4XX XXX XXX"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              autoFocus
            />
            <View style={styles.modalActions}>
              <View style={styles.modalBtn}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => {
                    setInviteModal(false)
                    setPhone('')
                  }}
                />
              </View>
              <View style={styles.modalBtn}>
                <Button
                  label="Send Invite"
                  onPress={sendInvite}
                  disabled={!phone.trim() || inviting}
                  loading={inviting}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  list: {
    marginTop: t.space.s,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: t.size.screenPadding,
  },
  modalSheet: {
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.panel,
    padding: t.space.l,
    gap: t.space.m,
  },
  modalSubtitle: {
    marginTop: -t.space.s,
  },
  modalActions: {
    flexDirection: 'row',
    gap: t.space.sm,
    marginTop: t.space.xs,
  },
  modalBtn: {
    flex: 1,
  },
}))
