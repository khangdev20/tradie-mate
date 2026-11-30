import React, { useEffect, useRef } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'
import { AppText } from '../../components/ds/AppText'

export function AuthMessage({ message, tone = 'danger' }: { message: string; tone?: 'danger' | 'muted' }) {
  const lastMessage = useRef('')
  useEffect(() => {
    if (message && message !== lastMessage.current && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message)
    }
    lastMessage.current = message
  }, [message])
  return <AppText tone={tone} accessibilityLiveRegion="polite">{message}</AppText>
}
