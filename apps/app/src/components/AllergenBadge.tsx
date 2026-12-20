import { View, Text, StyleSheet } from 'react-native'
import { allergenLabel, type Recipe } from '@recetario/shared'
import { useDietaryContext } from '../hooks/useDietaryContext'
import { conflictSummary } from '../utils/allergenCheck'
import { whoFor } from '../utils/householdDiners'
import { useThemeColors } from '../theme/tokens'

interface Props {
  recipe: Pick<Recipe, 'ingredients' | 'dietaryTags'>
  /** Show what and for whom next to the icon ("⚠️ Huevo (Sofi)"), not the icon alone. */
  showLabel?: boolean
}

// Compact conflict indicator for list/picker contexts (menu/pick.tsx, the
// weekly menu grid) where the full AllergenWarning banner would be too heavy.
// It always names the allergen and the person for screen readers, and with
// showLabel it says so on screen too: a bare icon reads as "something's off"
// and its absence reads as "safe" (Auditar 2026-10-05).
export function AllergenBadge({ recipe, showLabel = false }: Props) {
  const c = useThemeColors()
  const { profile, own, diners, incomplete } = useDietaryContext()

  if (incomplete && showLabel) {
    // Still say what is already known (the user's own allergies), then the gap
    const known =
      profile && own
        ? conflictSummary(recipe, profile, (r) => whoFor(r, own, diners), allergenLabel).text
        : ''
    return (
      <View testID="allergen-badge-unchecked" style={[s.pill, { backgroundColor: c.warningSoft }]}>
        <Text style={[s.label, { color: c.warningInk }]}>
          ⚠️ {known ? `${known} · ` : ''}Alergias del hogar sin revisar
        </Text>
      </View>
    )
  }
  if (!profile || !own) return null

  const summary = conflictSummary(recipe, profile, (r) => whoFor(r, own, diners), allergenLabel)
  if (!summary.text) return null

  return (
    <View
      testID="allergen-badge"
      accessible
      accessibilityRole="text"
      accessibilityLabel={summary.accessibilityLabel}
      style={[
        showLabel ? s.pill : s.badge,
        { backgroundColor: c.allergenSoft, borderColor: c.allergen },
      ]}
    >
      <Text style={s.icon}>{summary.hasAllergen ? '⚠️' : '🚫'}</Text>
      {showLabel && (
        <Text style={[s.label, { color: c.allergenInk }]} numberOfLines={2}>
          {summary.text}
        </Text>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  icon: { fontSize: 11 },
  label: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
})
