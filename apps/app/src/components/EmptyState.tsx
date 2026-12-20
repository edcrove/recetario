import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { useThemeColors, fonts, type, space, radius } from '../theme/tokens'

interface Props {
  icon: string
  message: string
  /** The one thing to do next, when there is one. */
  action?: { label: string; onPress: () => void; testID?: string }
}

/** A friendly empty screen: what it is for and the next step, not a lone gray line. */
export function EmptyState({ icon, message, action }: Props) {
  const c = useThemeColors()
  return (
    <View style={s.box}>
      <Text style={s.icon}>{icon}</Text>
      <Text style={[s.message, { color: c.ink, fontFamily: fonts.display }]}>{message}</Text>
      {action && (
        <TouchableOpacity
          testID={action.testID}
          accessibilityRole="button"
          style={[s.action, { borderColor: c.inkSoft }]}
          onPress={action.onPress}
        >
          <Text style={[s.actionText, { color: c.ink }]}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  box: { alignItems: 'center', paddingTop: space.xxl, paddingHorizontal: space.xl, gap: space.md },
  icon: { fontSize: type.xxl + 8 },
  message: { fontSize: type.md, lineHeight: 24, textAlign: 'center' },
  action: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  actionText: { fontWeight: '700' },
})
