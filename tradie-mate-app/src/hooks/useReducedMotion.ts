import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/** True when the OS "Reduce Motion" setting is on. Animations should snap instead. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let mounted = true
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (mounted) setReduced(value)
      })
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced)
    return () => {
      mounted = false
      sub?.remove()
    }
  }, [])

  return reduced
}
