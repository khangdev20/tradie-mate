import React from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { IconButton } from './IconButton'

export interface NavHeaderProps {
  title: string
  /** 'back' shows a chevron, 'close' shows an X (for modals like New job) */
  leading?: 'back' | 'close' | 'none'
  onLeadingPress?: () => void
  /** Spoken name of the leading button. Defaults to "Back" / "Close". */
  leadingLabel?: string
  /** Text action on the right, e.g. "Save" */
  actionLabel?: string
  onActionPress?: () => void
  /** Custom right-hand node (overrides actionLabel) */
  right?: React.ReactNode
  /** Hairline under the header. Default true. */
  divider?: boolean
}

/** Standard pushed-screen header: 44px back button, centred 17px title, optional action. */
export function NavHeader({
  title,
  leading = 'back',
  onLeadingPress,
  leadingLabel,
  actionLabel,
  onActionPress,
  right,
  divider = true,
}: NavHeaderProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()

  const trailing =
    right ??
    (actionLabel ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onActionPress}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <AppText variant="bodySm" weight="500" tone="accent">
          {actionLabel}
        </AppText>
      </Pressable>
    ) : (
      <View style={styles.slot} />
    ))

  return (
    <View style={[styles.root, { paddingTop: insets.top }, divider && styles.divider]}>
      <View style={styles.bar}>
        {leading === 'none' ? (
          <View style={styles.slot} />
        ) : (
          <IconButton
            icon={leading === 'close' ? 'close' : 'chevronLeft'}
            accessibilityLabel={leadingLabel ?? (leading === 'close' ? 'Close' : 'Back')}
            onPress={onLeadingPress}
            color={colors.text}
          />
        )}
        <AppText variant="navTitle" accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </AppText>
        {trailing}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { backgroundColor: t.colors.bg },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  bar: {
    height: t.size.header,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space.sm,
  },
  title: { flex: 1, textAlign: 'center' },
  slot: { width: t.size.touch },
  action: { minWidth: t.size.touch, height: t.size.touch, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}))
