import React from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Avatar } from './Avatar'

export interface SelectableRowProps {
  title: string
  subtitle?: string
  selected: boolean
  onToggle: () => void
  /** Show an initials avatar for the title. Default true. */
  avatar?: boolean
  divider?: boolean
  testID?: string
}

/** Multi-select row with a check circle (Invite customers). */
export function SelectableRow({ title, subtitle, selected, onToggle, avatar = true, divider = true, testID }: SelectableRowProps) {
  const styles = useStyles()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ checked: selected }}
      onPress={onToggle}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      {avatar ? <Avatar name={title} /> : null}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="label" tone="muted" style={styles.subtitle}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <CheckCircle checked={selected} />
    </Pressable>
  )
}

export function CheckCircle({ checked, size = 26 }: { checked: boolean; size?: number }) {
  const { colors, scheme } = useTheme()
  const ring = checked ? colors.accentText : colors.hairlineStrong
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Circle cx={12} cy={12} r={10} fill={checked ? ring : 'none'} stroke={ring} strokeWidth={1.75} />
      {checked ? (
        <Path
          d="M7.5 12.5l3 3 6-6.5"
          fill="none"
          stroke={scheme === 'dark' ? colors.bg : colors.onAccent}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </Svg>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: t.space.s },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  text: { flex: 1 },
  subtitle: { marginTop: 1 },
  pressed: { opacity: 0.7 },
}))
