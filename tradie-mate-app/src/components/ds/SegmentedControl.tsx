import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface SegmentOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentOption<T>>
  value: T
  onChange: (value: T) => void
  /** Spoken name of the group, e.g. "Filter jobs" */
  accessibilityLabel: string
  style?: StyleProp<ViewStyle>
}

/** Week/Month/Year, Upcoming/Done/All, Fixed price/Hourly. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  style,
}: SegmentedControlProps<T>) {
  const styles = useStyles()
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.track, style]}>
      {options.map((opt) => {
        const selected = opt.value === value
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(opt.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <AppText variant="label" weight={selected ? '600' : '500'} tone={selected ? 'default' : 'muted'} numberOfLines={1}>
              {opt.label}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  track: {
    flexDirection: 'row',
    gap: t.space.xs,
    padding: t.space.xs,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fillSoft,
  },
  segment: {
    flex: 1,
    minHeight: t.size.touch,
    borderRadius: t.radius.segment,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.xs,
  },
  selected: { backgroundColor: t.colors.segmentSelected, borderColor: t.scheme === 'dark' ? 'transparent' : t.colors.hairline },
}))
