import { useEffect, useState } from 'react'
import { Text, StyleSheet } from 'react-native'
import { onlineManager } from '@tanstack/react-query'
import { useThemeColors } from '../theme/tokens'

/** Says, while there is no signal, that what you see is the last saved copy. */
export function OfflineBanner() {
  const c = useThemeColors()
  const [online, setOnline] = useState(() => onlineManager.isOnline())
  useEffect(() => onlineManager.subscribe(setOnline), [])
  if (online) return null
  return (
    <Text
      testID="offline-banner"
      accessibilityRole="alert"
      style={[s.banner, { backgroundColor: c.warningSoft, color: c.warningInk }]}
    >
      Sin conexión: ves lo último guardado en este dispositivo.
    </Text>
  )
}

const s = StyleSheet.create({
  banner: { paddingVertical: 8, paddingHorizontal: 12, fontSize: 13, textAlign: 'center' },
})
