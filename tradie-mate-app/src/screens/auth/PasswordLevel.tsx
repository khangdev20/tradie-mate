import React, { useEffect, useRef, useState } from 'react'
import { Animated, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ds/AppText'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { makeStyles } from '../../theme'

export interface PasswordRules {
  /** 8 or more characters */
  length: boolean
  /** A number or a symbol */
  complexity: boolean
  /** Not the email, or the part of it before the @ (any case) */
  notEmail: boolean
}

/** Same three rules as the API (`services/password-rules.ts`). The server decides; this only guides. */
export function checkPasswordRules(password: string, email?: string | null): PasswordRules {
  const normalised = email?.trim().toLowerCase()
  const candidate = password.trim().toLowerCase()
  const local = normalised?.split('@')[0] ?? ''
  const sameAsEmail = !!normalised && (candidate === normalised || (local.length > 0 && candidate === local))
  return {
    length: password.length >= 8,
    complexity: /[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password),
    notEmail: password.length > 0 && !sameAsEmail,
  }
}

export const countPasswordRules = (rules: PasswordRules) => Object.values(rules).filter(Boolean).length

export const isPasswordLevel = (password: string, email?: string | null) =>
  countPasswordRules(checkPasswordRules(password, email)) === 3

const BUBBLE_WIDTH = 56
// Where the bubble rests for 0..3 rules met, as a share of the track. 3 sits between the two marks.
const POSITIONS = [0.14, 0.26, 0.38, 0.5]

interface PasswordLevelProps {
  password: string
  /** The account email, for the "not your email" rule. Leave out when it is not known (reset). */
  email?: string | null
}

export function PasswordLevel({ password, email }: PasswordLevelProps) {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const reduceMotion = useReducedMotion()
  const rules = checkPasswordRules(password, email)
  const met = countPasswordRules(rules)
  const level = met === 3
  const [width, setWidth] = useState(0)
  const progress = useRef(new Animated.Value(met)).current

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(met)
      return
    }
    const animation = Animated.timing(progress, { toValue: met, duration: 350, useNativeDriver: true })
    animation.start()
    return () => animation.stop()
  }, [met, progress, reduceMotion])

  const translateX = progress.interpolate({
    inputRange: [0, 1, 2, 3],
    outputRange: POSITIONS.map((share) => share * width - BUBBLE_WIDTH / 2),
  })

  const summary = t('auth.passwordStrength', { level: t(`auth.passwordLevel${met}`), count: met })
  const chips: Array<[keyof PasswordRules, string, string]> = [
    ['length', t('auth.ruleLength'), t('auth.ruleLengthA11y')],
    ['complexity', t('auth.ruleComplexity'), t('auth.ruleComplexityA11y')],
    ['notEmail', t('auth.ruleNotEmail'), t('auth.ruleNotEmailA11y')],
  ]

  return (
    <View style={styles.root}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={summary}
        accessibilityValue={{ min: 0, max: 3, now: met }}
        accessibilityLiveRegion="polite"
      >
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.track, level && styles.trackLevel]}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <View style={[styles.mark, { left: width / 2 - 34 }]} />
          <View style={[styles.mark, { left: width / 2 + 32 }]} />
          <Animated.View style={[styles.bubble, level && styles.bubbleLevel, { transform: [{ translateX }] }]} />
        </View>
        <AppText variant="label" tone="muted" style={styles.summary}>{summary}</AppText>
      </View>
      <View style={styles.chips}>
        {chips.map(([key, label, spoken]) => (
          <View
            key={key}
            accessible
            accessibilityLabel={`${spoken}, ${t(rules[key] ? 'auth.ruleMet' : 'auth.ruleNotMet')}`}
            style={[styles.chip, rules[key] && styles.chipMet]}
          >
            <AppText variant="caption" tone={rules[key] ? 'accent' : 'muted'} weight="500" importantForAccessibility="no">
              {label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.sm },
  track: {
    height: 40,
    borderRadius: 20,
    backgroundColor: t.colors.fillSoft,
    borderWidth: 1.5,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  trackLevel: { backgroundColor: t.colors.ctaTint, borderColor: t.colors.accent },
  mark: { position: 'absolute', top: 8, bottom: 8, width: 1.5, backgroundColor: t.colors.textMuted, opacity: 0.5 },
  bubble: {
    position: 'absolute',
    top: 8,
    left: 0,
    width: BUBBLE_WIDTH,
    height: 21,
    borderRadius: 11,
    backgroundColor: t.colors.surface,
    borderWidth: 1.5,
    borderColor: t.colors.textMuted,
  },
  bubbleLevel: { borderColor: t.colors.accent },
  summary: { marginTop: t.space.s },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 28,
    justifyContent: 'center',
    borderRadius: t.radius.pill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipMet: { borderColor: t.colors.accent, backgroundColor: t.colors.ctaTint },
}))
