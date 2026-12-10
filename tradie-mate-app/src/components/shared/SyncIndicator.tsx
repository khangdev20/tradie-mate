import React from 'react'
import { Pressable, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { AppText, makeStyles, useTheme } from '@tradiemate/ui-native'

interface SyncIndicatorProps {
  status: 'online' | 'syncing' | 'offline'
  queuedCount?: number
  onPress?: () => void
}

export function SyncIndicator({ status, queuedCount = 0, onPress }: SyncIndicatorProps) {
  const styles = useStyles()
  const { colors } = useTheme()

  const iconName =
    status === 'online' ? 'wifi' : status === 'syncing' ? 'sync' : 'wifi-off'

  const iconColor =
    status === 'online' ? colors.positiveDot : colors.warnDot

  const label =
    status === 'online'
      ? queuedCount > 0
        ? `${queuedCount} queued`
        : 'Online'
      : status === 'syncing'
        ? 'Syncing...'
        : queuedCount > 0
          ? `Offline · ${queuedCount} queued`
          : 'Offline'

  const content = (
    <View style={styles.container}>
      <MaterialCommunityIcons name={iconName} size={15} color={iconColor} />
      <AppText variant="micro">{label}</AppText>
    </View>
  )

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Sync status: ${label}`}
        style={({ pressed }) => [styles.touch, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    )
  }

  return content
}

const useStyles = makeStyles((t) => ({
  touch: {
    minHeight: t.size.touch,
    justifyContent: 'center',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors.fill,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.pill,
    gap: t.space.xs,
  },
  pressed: {
    opacity: 0.7,
  },
}))
