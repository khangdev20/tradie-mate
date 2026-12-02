import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText, type TextTone } from './AppText'
import { Icon } from './Icon'

export interface FieldRowProps {
  label: string
  value?: string
  /** Shown in muted colour when there is no value */
  placeholder?: string
  valueTone?: TextTone
  /** Larger value (scanned total) */
  large?: boolean
  /** Right-aligned note, e.g. "Worked out for you" */
  note?: string
  /** Pale amber background asking the user to check this value */
  highlight?: boolean
  /** Custom content under the label instead of the value text (TextInput, photos…) */
  children?: React.ReactNode
  onPress?: () => void
  accessibilityHint?: string
  divider?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Label-over-value form row (New job, Add expense, Snap a docket). Tappable rows show a chevron. */
export function FieldRow({
  label,
  value,
  placeholder,
  valueTone = 'default',
  large,
  note,
  highlight,
  children,
  onPress,
  accessibilityHint,
  divider = true,
  style,
  testID,
}: FieldRowProps) {
  const styles = useStyles()
  const { colors } = useTheme()

  const body = (
    <>
      <View style={styles.text}>
        <AppText variant="label" tone={highlight ? 'warning' : 'muted'}>
          {label}
        </AppText>
        {children ??
          (value || placeholder ? (
            <AppText
              variant={large ? 'stat' : 'bodyStrong'}
              tone={value ? valueTone : 'muted'}
              style={styles.value}
            >
              {value ?? placeholder}
            </AppText>
          ) : null)}
      </View>
      {note ? (
        <AppText variant="caption" tone="muted">
          {note}
        </AppText>
      ) : null}
      {onPress ? <Icon name="chevronRight" size={20} color={colors.textMuted} /> : null}
    </>
  )

  const rowStyle = [styles.row, highlight && styles.highlight, divider && styles.divider, style]

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? placeholder ?? ''}${highlight ? ', please check' : ''}`}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [...rowStyle, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    )
  }
  return (
    <View testID={testID} style={rowStyle}>
      {body}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.m,
  },
  highlight: { backgroundColor: t.colors.warnTint, marginHorizontal: -t.size.screenPadding, paddingHorizontal: t.size.screenPadding },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  text: { flex: 1, minWidth: 0 },
  value: { marginTop: 6 },
  pressed: { opacity: 0.7 },
}))
