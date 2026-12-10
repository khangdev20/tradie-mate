import React from 'react'
import { ScrollView, StatusBar, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'

export interface ScreenProps {
  children: React.ReactNode
  /** Rendered above the content, outside the scroll area (e.g. NavHeader) */
  header?: React.ReactNode
  /** Pinned below the content (e.g. primary button, tab bar) */
  footer?: React.ReactNode
  scroll?: boolean
  refreshControl?: ScrollViewProps['refreshControl']
  /** Horizontal 24px padding on the content. Default true. */
  padded?: boolean
  /** Add the top safe-area inset to the content. Off when a header handles it. */
  insetTop?: boolean
  contentStyle?: StyleProp<ViewStyle>
  testID?: string
}

export function Screen({
  children,
  header,
  footer,
  scroll = false,
  refreshControl,
  padded = true,
  insetTop = !header,
  contentStyle,
  testID,
}: ScreenProps) {
  const styles = useStyles()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const content = [
    padded && styles.padded,
    insetTop && { paddingTop: insets.top + theme.space.sm },
    contentStyle,
  ]

  return (
    <View style={styles.root} testID={testID}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.bg}
      />
      {header}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, content]}>{children}</View>
      )}
      {footer}
    </View>
  )
}

/** Pinned bottom area for a primary action, respecting the home indicator. */
export function ScreenFooter({ children, divider = false }: { children: React.ReactNode; divider?: boolean }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.footer, divider && styles.footerDivider, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  flex: { flex: 1 },
  padded: { paddingHorizontal: t.size.screenPadding },
  footer: { paddingHorizontal: t.size.screenPadding, paddingTop: t.space.sm, gap: t.space.sm, backgroundColor: t.colors.bg },
  footerDivider: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
}))
