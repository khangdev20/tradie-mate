import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'

export interface EmptyStateProps {
  title: string
  message?: string
  icon?: IconName
  actionLabel?: string
  onActionPress?: () => void
  style?: StyleProp<ViewStyle>
}

export function EmptyState({ title, message, icon, actionLabel, onActionPress, style }: EmptyStateProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={[styles.root, style]}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={28} color={colors.textMuted} />
        </View>
      ) : null}
      <AppText variant="bodyStrong" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="label" tone="muted" align="center">
          {message}
        </AppText>
      ) : null}
      {actionLabel ? (
        <Button label={actionLabel} onPress={onActionPress} variant="secondary" size="sm" fullWidth={false} style={styles.action} />
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { alignItems: 'center', paddingVertical: t.space.xxl, paddingHorizontal: t.space.l, gap: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.s,
  },
  action: { marginTop: t.space.sm, alignSelf: 'center' },
}))
