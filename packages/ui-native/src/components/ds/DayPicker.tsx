import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export const WEEK_DAYS = [
  { short: 'M', long: 'Monday' },
  { short: 'T', long: 'Tuesday' },
  { short: 'W', long: 'Wednesday' },
  { short: 'T', long: 'Thursday' },
  { short: 'F', long: 'Friday' },
  { short: 'S', long: 'Saturday' },
  { short: 'S', long: 'Sunday' },
] as const

export interface DayPickerProps {
  /** 7 booleans, Monday first */
  value: boolean[]
  onChange: (next: boolean[]) => void
  style?: StyleProp<ViewStyle>
}

/** Working-days toggles (Knock-off). Each day reads its full name. */
export function DayPicker({ value, onChange, style }: DayPickerProps) {
  const styles = useStyles()
  return (
    <View style={[styles.row, style]} accessibilityLabel="Working days">
      {WEEK_DAYS.map((d, i) => {
        const on = !!value[i]
        return (
          <Pressable
            key={d.long}
            accessibilityRole="checkbox"
            accessibilityLabel={d.long}
            accessibilityState={{ checked: on }}
            onPress={() => {
              const next = [...value]
              next[i] = !on
              onChange(next)
            }}
            style={[styles.day, on ? styles.on : styles.off]}
          >
            <AppText variant="bodySm" weight="500" tone={on ? 'onInverse' : 'muted'}>
              {d.short}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minWidth: 0, height: t.size.touch, borderRadius: t.radius.control, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: t.colors.inverse },
  off: { backgroundColor: 'transparent', borderWidth: 1, borderColor: t.colors.hairlineStrong },
}))
