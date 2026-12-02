import React from 'react'
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { Icon } from './Icon'

export interface PhotoStripProps {
  photos: Array<{ id: string; source: ImageSourcePropType; label?: string }>
  onAdd?: () => void
  onPhotoPress?: (id: string) => void
  addLabel?: string
}

/** Row of 64px photo thumbnails plus a dashed "Add photo" tile (New job). */
export function PhotoStrip({ photos, onAdd, onPhotoPress, addLabel = 'Add photo' }: PhotoStripProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.row}>
      {photos.map((p, i) => (
        <Pressable
          key={p.id}
          accessibilityRole="imagebutton"
          accessibilityLabel={p.label ?? `Photo ${i + 1}`}
          onPress={() => onPhotoPress?.(p.id)}
          style={styles.tile}
        >
          <Image source={p.source} style={styles.image} />
        </Pressable>
      ))}
      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          onPress={onAdd}
          style={({ pressed }) => [styles.tile, styles.add, pressed && styles.pressed]}
        >
          <Icon name="camera" color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s, marginTop: 10 },
  tile: { width: 64, height: 64, borderRadius: t.radius.control, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  add: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: t.colors.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
}))
