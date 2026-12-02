import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

/** 32px green rounded square with a tick + "TradieMate" wordmark (Sign in). */
export function BrandMark({ showName = true }: { showName?: boolean }) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="TradieMate">
      <View style={styles.mark}>
        <Icon name="check" size={20} strokeWidth={2.25} color={colors.onAccent} />
      </View>
      {showName ? (
        <AppText variant="navTitle" importantForAccessibility="no" accessibilityElementsHidden>
          TradieMate
        </AppText>
      ) : null}
    </View>
  )
}

export interface ChatBubbleProps {
  text: string
  /** Spoken prefix, e.g. "Auto-reply preview" */
  accessibilityLabelPrefix?: string
  style?: StyleProp<ViewStyle>
}

/** Incoming-message bubble for previews (Knock-off auto-reply, invite SMS). */
export function ChatBubble({ text, accessibilityLabelPrefix, style }: ChatBubbleProps) {
  const styles = useStyles()
  return (
    <View
      style={[styles.bubble, style]}
      accessible
      accessibilityLabel={accessibilityLabelPrefix ? `${accessibilityLabelPrefix}: ${text}` : text}
    >
      <AppText variant="bodySm" style={styles.bubbleText}>
        {text}
      </AppText>
    </View>
  )
}

export interface ScanFrameProps {
  title: string
  message?: string
  icon?: IconName
  style?: StyleProp<ViewStyle>
}

/** Camera-style frame with corner brackets (Receipt scanned, Docket scanned). */
export function ScanFrame({ title, message, icon = 'checkCircle', style }: ScanFrameProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={[styles.frame, style]} accessible accessibilityLabel={[title, message].filter(Boolean).join('. ')}>
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
      <Icon name={icon} size={28} color={colors.accentText} />
      <AppText variant="bodySm" weight="500">
        {title}
      </AppText>
      {message ? (
        <AppText variant="caption" tone="muted">
          {message}
        </AppText>
      ) : null}
    </View>
  )
}

const C = 22
const useStyles = makeStyles((t) => ({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: 292,
    backgroundColor: t.colors.fill,
    borderRadius: t.radius.bubble,
    borderBottomLeftRadius: 6,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.m,
  },
  bubbleText: { lineHeight: 21 },
  frame: {
    height: 168,
    borderRadius: t.radius.card,
    backgroundColor: t.scheme === 'dark' ? t.colors.fill : t.colors.fillSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.s,
  },
  corner: { position: 'absolute', width: C, height: C, borderColor: t.colors.text },
  tl: { left: 16, top: 16, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 6 },
  tr: { right: 16, top: 16, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 6 },
  bl: { left: 16, bottom: 16, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 6 },
  br: { right: 16, bottom: 16, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 6 },
}))
