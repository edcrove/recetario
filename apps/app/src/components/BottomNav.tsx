import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { NAV_ITEMS, activeNavHref, navMode, showsBottomNav } from '../utils/bottomNav'
import { useThemeColors, type } from '../theme/tokens'

/**
 * One bottom bar for the main places, like every recipe app the family knows:
 * replaces the crowded home button row and the hidden library/profile menu.
 */
export function BottomNav() {
  const c = useThemeColors()
  const pathname = usePathname()
  const router = useRouter()
  if (!showsBottomNav(pathname)) return null
  const active = activeNavHref(pathname)
  return (
    <View
      testID="bottom-nav"
      accessibilityRole="tablist"
      style={[s.bar, { backgroundColor: c.surface, borderTopColor: c.line }]}
    >
      {NAV_ITEMS.map((item) => {
        const selected = item.href === active
        return (
          <TouchableOpacity
            key={item.href}
            testID={item.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            accessibilityLabel={item.label}
            style={s.item}
            onPress={() => {
              if (selected) return
              if (navMode(pathname) === 'push') router.push(item.href as never)
              else router.dismissTo(item.href as never)
            }}
          >
            <Text style={s.icon}>{item.icon}</Text>
            <Text
              style={[
                s.label,
                { color: selected ? c.terracotta : c.inkSoft },
                selected && s.labelOn,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    // index.html uses viewport-fit=cover: keep the labels above the home indicator
    paddingBottom:
      Platform.OS === 'web'
        ? ('calc(4px + env(safe-area-inset-bottom, 0px))' as unknown as number)
        : 4,
  },
  item: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  icon: { fontSize: 20 },
  label: { fontSize: type.xs, fontWeight: '600' },
  labelOn: { fontWeight: '800' },
})
