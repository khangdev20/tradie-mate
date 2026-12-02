import React from 'react'
import { TextInput, View } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'

export interface AmountFieldProps {
  /** Digits as typed, without "$", e.g. "286.00" */
  value: string
  onChangeText: (text: string) => void
  /** Spoken label, e.g. "Quote amount" */
  accessibilityLabel: string
  /** Line under the amount, e.g. "Includes GST $26.00" */
  caption?: string
  placeholder?: string
}

/** Large 40px money input with a "$" prefix (New job quote, Cash received). */
export function AmountField({ value, onChangeText, accessibilityLabel, caption, placeholder = '0.00' }: AmountFieldProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View>
      <View style={styles.row}>
        <AppText variant="hero" tone={value ? 'default' : 'muted'} importantForAccessibility="no" accessibilityElementsHidden>
          $
        </AppText>
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          accessibilityLabel={`${accessibilityLabel}, dollars`}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accentText}
          maxFontSizeMultiplier={1.3}
          style={styles.input}
        />
      </View>
      {caption ? (
        <AppText variant="label" tone="muted">
          {caption}
        </AppText>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center' },
  input: {
    flex: 1,
    paddingVertical: 0,
    minHeight: 48,
    fontSize: 40,
    lineHeight: 48,
    fontWeight: '600',
    letterSpacing: -1.2,
    color: t.colors.text,
    fontVariant: ['tabular-nums'],
  },
}))
