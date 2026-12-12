import React from 'react'
import { View } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'

export interface AvatarProps {
  name: string
  /** 44 (lists, default) or 52 (invoice header, profile) */
  size?: 44 | 52 | 64
  /** soft = light fill (lists), strong = ink (invoice header) */
  tone?: 'soft' | 'strong'
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

/** Initials avatar. Decorative: the name is read from the row next to it. */
export function Avatar({ name, size = 44, tone = 'soft' }: AvatarProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const fontSize = size >= 52 ? 20 : 15
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.base, tone === 'strong' ? styles.strong : styles.soft, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <AppText
        variant="bodyStrong"
        weight="600"
        style={{
          fontSize,
          lineHeight: fontSize + 4,
          color: tone === 'strong' ? colors.avatarStrongFg : colors.text,
        }}
      >
        {initialsOf(name)}
      </AppText>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  base: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // Light: #F1EFE8. Dark artboards use darkFill (#242422) for list avatars.
  soft: { backgroundColor: t.scheme === 'dark' ? t.colors.fill : t.colors.fillSoft },
  strong: { backgroundColor: t.colors.avatarStrongBg },
}))
