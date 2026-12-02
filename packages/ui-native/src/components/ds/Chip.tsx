import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface ChipProps {
  label: string
  selected?: boolean
  onPress?: () => void
  /** 'radio' inside a ChipGroup, 'button' for a standalone toggle */
  role?: 'button' | 'radio'
  testID?: string
}

/** 44px pill. Selected = ink background, white text. */
export function Chip({ label, selected = false, onPress, role = 'button', testID }: ChipProps) {
  const styles = useStyles()
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
    >
      <AppText variant="bodySm" weight="500" tone={selected ? 'onInverse' : 'default'}>
        {label}
      </AppText>
    </Pressable>
  )
}

export interface ChipGroupProps<T extends string> {
  options: Array<{ value: T; label: string }>
  value: T | null
  onChange: (value: T) => void
  /** Spoken group name, e.g. "Category" */
  accessibilityLabel: string
  style?: StyleProp<ViewStyle>
}

/** Single-select chip set that wraps onto new lines (Category, Save as). */
export function ChipGroup<T extends string>({ options, value, onChange, accessibilityLabel, style }: ChipGroupProps<T>) {
  const styles = useStyles()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[styles.group, style]}>
      {options.map((o) => (
        <Chip key={o.value} role="radio" label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  chip: {
    minHeight: t.size.touch,
    paddingHorizontal: t.space.m,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: t.colors.inverse },
  pressed: { opacity: 0.8 },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
}))
