import React from 'react'
import { Pressable, View } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useHaptics } from '../../hooks/useHaptics'
import { AppText } from './AppText'
import { Icon } from './Icon'

export interface OtpInputProps {
  value: string
  length?: number
  /** Shows a red underline and announces the error */
  error?: string
}

/** Display-only code boxes; pair with NumberPad for input (Verify code). */
export function OtpInput({ value, length = 6, error }: OtpInputProps) {
  const styles = useStyles()
  const digits = value.slice(0, length).split('')
  return (
    <View>
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={`Code, ${digits.length} of ${length} digits entered`}
        accessibilityLiveRegion="polite"
        style={styles.row}
      >
        {Array.from({ length }).map((_, i) => {
          const active = i === digits.length
          return (
            <View key={i} style={[styles.box, active && styles.active, !!error && styles.error]}>
              <AppText variant="title" style={styles.digit}>
                {digits[i] ?? ''}
              </AppText>
            </View>
          )
        })}
      </View>
      {error ? (
        <AppText variant="label" tone="danger" style={styles.errorText} accessibilityLiveRegion="assertive">
          {error}
        </AppText>
      ) : null}
    </View>
  )
}

export interface NumberPadProps {
  onDigit: (digit: string) => void
  onDelete: () => void
  /** Optional bottom-left key, e.g. "." for amounts. Empty by default. */
  extraKey?: string
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'extra', '0', 'delete'] as const

/** 3×4 on-screen keypad, 60px keys. */
export function NumberPad({ onDigit, onDelete, extraKey }: NumberPadProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { triggerLight } = useHaptics()
  return (
    <View style={styles.pad}>
      {KEYS.map((k) => {
        if (k === 'extra' && !extraKey) {
          return <View key={k} style={styles.key} importantForAccessibility="no" accessibilityElementsHidden />
        }
        const label = k === 'extra' ? extraKey! : k
        return (
          <Pressable
            key={k}
            accessibilityRole="keyboardkey"
            accessibilityLabel={k === 'delete' ? 'Delete' : label}
            onPress={() => {
              triggerLight()
              if (k === 'delete') onDelete()
              else onDigit(label)
            }}
            style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
          >
            {k === 'delete' ? (
              <Icon name="backspace" size={26} color={colors.text} />
            ) : (
              <AppText style={styles.keyText}>{label}</AppText>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space.sm },
  box: {
    flex: 1,
    height: 64,
    backgroundColor: t.colors.fill,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { borderBottomWidth: 2, borderBottomColor: t.colors.text },
  error: { borderBottomColor: t.colors.dangerText },
  digit: { fontSize: 28 },
  errorText: { marginTop: t.space.sm },
  pad: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space.xs },
  key: { width: '33.333%', height: 60, borderRadius: t.radius.control, alignItems: 'center', justifyContent: 'center' },
  keyPressed: { backgroundColor: t.colors.fill },
  keyText: { fontSize: 26, lineHeight: 32, fontWeight: '500' },
}))
