import React, { forwardRef, useState } from 'react'
import { Pressable, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  /** Visible label above the field. If omitted, pass accessibilityLabel. */
  label?: string
  hint?: string
  error?: string
  /**
   * Validation tint on the border. Colour is never the only channel: pass `error`
   * (for `'error'`) or `hint` (for `'success'`/`'warning'`) so the state is in words too.
   * `error` string takes precedence over `status`. Default: `'default'`.
   */
  status?: 'default' | 'success' | 'warning' | 'error'
  /** Icon inside the field on the left (search) */
  leadingIcon?: IconName
  /** Node before the input inside the same row (e.g. "+61" picker in PhoneField) */
  prefix?: React.ReactNode
  /** Node after the input inside the field (e.g. Show / Hide for passwords) */
  trailing?: React.ReactNode
  containerStyle?: StyleProp<ViewStyle>
}

/** 56px filled input, radius 12. Focus shows a 1.5px accent ring for visibility. */
export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, hint, error, status = 'default', leadingIcon, prefix, trailing, containerStyle, onFocus, onBlur, accessibilityLabel, editable = true, ...input },
  ref,
) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)

  // Colour must always be paired with words (WCAG 1.4.1). A non-default status
  // with no helper text would signal state by colour alone — warn the caller in dev.
  if (__DEV__ && status !== 'default' && !hint && !error) {
    console.warn(
      `TextField: status="${status}" needs a paired "hint" (success/warning) or "error" text; ` +
        'the border colour must not be the only signal. No text was supplied.',
    )
  }

  const statusBorder =
    status === 'success'
      ? styles.statusSuccess
      : status === 'warning'
        ? styles.statusWarning
        : status === 'error'
          ? styles.errored
          : null

  return (
    <View style={containerStyle}>
      {label ? (
        <AppText variant="label" tone="muted" style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>
          {label}
        </AppText>
      ) : null}
      <View style={styles.row}>
        {prefix}
        <View style={[styles.field, statusBorder, focused && styles.focused, !!error && styles.errored, !editable && styles.readOnly]}>
          {leadingIcon ? <Icon name={leadingIcon} size={20} color={colors.textMuted} /> : null}
          <TextInput
            ref={ref}
            {...input}
            editable={editable}
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityHint={error ?? hint}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accentText}
            onFocus={(e) => {
              setFocused(true)
              onFocus?.(e)
            }}
            onBlur={(e) => {
              setFocused(false)
              onBlur?.(e)
            }}
            style={[styles.input, input.multiline && styles.multilineInput]}
          />
          {trailing}
        </View>
      </View>
      {error ? (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Icon name="alert" size={16} color={colors.dangerText} />
          <AppText variant="caption" tone="danger" style={styles.flex}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="label" tone="muted" style={styles.hint}>
          {hint}
        </AppText>
      ) : null}
    </View>
  )
})

export interface PhoneFieldProps extends Omit<TextFieldProps, 'prefix' | 'keyboardType'> {
  countryCode?: string
  onCountryPress?: () => void
}

/** "+61" picker + mobile number input (Sign in). */
export const PhoneField = forwardRef<TextInput, PhoneFieldProps>(function PhoneField(
  { countryCode = '+61', onCountryPress, ...rest },
  ref,
) {
  const styles = useStyles()
  const { colors } = useTheme()
  const prefix = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Country code ${countryCode}`}
      accessibilityHint="Changes the country code"
      onPress={onCountryPress}
      style={styles.country}
    >
      <AppText variant="button">{countryCode}</AppText>
      <Icon name="chevronDown" size={18} color={colors.textMuted} strokeWidth={2} />
    </Pressable>
  )
  return (
    <TextField
      ref={ref}
      textContentType="telephoneNumber"
      autoComplete="tel"
      {...rest}
      prefix={prefix}
      keyboardType="phone-pad"
    />
  )
})

/** Search box with magnifier (Customers, Jobs). */
export const SearchField = forwardRef<TextInput, Omit<TextFieldProps, 'leadingIcon' | 'label'> & { accessibilityLabel: string }>(
  function SearchField(props, ref) {
    return <TextField ref={ref} leadingIcon="search" returnKeyType="search" autoCorrect={false} {...props} />
  },
)

const useStyles = makeStyles((t) => ({
  label: { marginBottom: t.space.s },
  row: { flexDirection: 'row', gap: 10 },
  field: {
    flex: 1,
    minHeight: t.size.buttonLg,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    borderWidth: 1.5,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: t.space.m,
  },
  focused: { borderColor: t.colors.accentText },
  errored: { borderColor: t.colors.dangerText },
  statusSuccess: { borderColor: t.colors.positiveDot },
  statusWarning: { borderColor: t.colors.warnDot },
  readOnly: { opacity: 0.7 },
  input: {
    flex: 1,
    minWidth: 0,
    height: t.size.buttonMd,
    paddingVertical: 0,
    fontSize: 17,
    fontWeight: '500',
    color: t.colors.text,
  },
  multilineInput: {
    height: undefined,
    minHeight: 96,
    paddingVertical: 12,
    textAlignVertical: 'top',
  },
  country: {
    height: t.size.buttonLg,
    paddingHorizontal: 14,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  message: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: t.space.s },
  hint: { marginTop: t.space.sm },
  flex: { flex: 1 },
}))
