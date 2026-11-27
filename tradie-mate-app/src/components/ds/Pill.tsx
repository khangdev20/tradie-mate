import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface PillProps {
  label: string
  style?: StyleProp<ViewStyle>
}

/** Small floating label on maps and media, e.g. "18 min · 7.4 km". Not interactive. */
export function Pill({ label, style }: PillProps) {
  const styles = useStyles()
  return (
    <View style={[styles.pill, style]}>
      <AppText variant="caption" weight="600">
        {label}
      </AppText>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.pill,
    paddingVertical: 6,
    paddingHorizontal: t.space.sm,
  },
}))
