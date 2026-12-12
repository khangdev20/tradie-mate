import React, { useRef } from 'react'
import { Modal, PanResponder, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button, makeStyles, useReducedMotion } from '@tradiemate/ui-native'

interface ActionSheetProps {
  visible: boolean
  title: string
  options: { label: string; onPress: () => void }[]
  onClose: () => void
}

/** Short bottom sheet of choices. Closes on Cancel, the backdrop, swipe down and Android back. */
export function ActionSheet({ visible, title, options, onClose }: ActionSheetProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const close = useRef(onClose)
  close.current = onClose
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 10,
      onPanResponderRelease: (_, g) => {
        if (g.dy > 60) close.current()
      },
    }),
  ).current

  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Cancel is the spoken way out, so the backdrop stays out of the reading order. */}
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <View
          {...swipe.panHandlers}
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
        >
          <AppText variant="navTitle" accessibilityRole="header" align="center">
            {title}
          </AppText>
          {options.map((option, i) => (
            <Button
              key={option.label}
              label={option.label}
              size="lg"
              variant={i === 0 ? 'primary' : 'secondary'}
              onPress={option.onPress}
            />
          ))}
          <Button label="Cancel" size="md" variant="text" onPress={onClose} style={styles.cancel} />
        </View>
      </View>
    </Modal>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  cancel: { alignSelf: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheet: {
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.control * 2,
    borderTopRightRadius: t.radius.control * 2,
    paddingTop: t.space.ml,
    paddingHorizontal: t.size.screenPadding,
    gap: t.space.sm,
  },
}))
