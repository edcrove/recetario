import { View, Text, StyleSheet } from 'react-native'
import { useDietaryContext } from '../hooks/useDietaryContext'
import { whoFor } from '../utils/householdDiners'
import { allergenLabel, type Recipe } from '@recetario/shared'
import { checkAllergens, DIETARY_LABELS } from '../utils/allergenCheck'
import { useThemeColors, type ThemeColors } from '../theme/tokens'

interface Props {
  recipe: Recipe
  ownerId?: string
}

export function AllergenWarning({ recipe }: Props) {
  const s = makeStyles(useThemeColors())
  const { profile, own, diners, incomplete } = useDietaryContext()

  const unchecked = incomplete ? (
    <Text testID="allergen-unchecked" style={s.unchecked}>
      ⚠️ No pudimos cargar las alergias del hogar: verificá la etiqueta de cada producto.
    </Text>
  ) : null
  if (!profile || !own) return unchecked

  // "Maní (Sofi)": with diners in the household, say whom each one is for
  const forWhom = (restriction: string) => {
    const who = whoFor(restriction, own, diners)
    return who.length > 0 && who.join() !== 'vos' ? ` (${who.join(', ')})` : ''
  }
  const dietLabel = (d: string) => `${DIETARY_LABELS[d] ?? d}${forWhom(d)}`

  const { matchedAllergens, unmetDietary, unverifiedDietary } = checkAllergens(recipe, profile)
  // Matching is by ingredient name, so a recipe with no match is not proof it
  // is safe: anyone with allergies always sees the caveat.
  const hasAllergies = (profile.allergens ?? []).length > 0

  if (matchedAllergens.length + unmetDietary.length + unverifiedDietary.length === 0) {
    if (unchecked) return unchecked
    if (!hasAllergies) return null
    return (
      <Text testID="allergen-disclaimer" style={s.note}>
        No encontramos tus alérgenos en los nombres de los ingredientes. Es una detección
        automática: verificá la etiqueta de cada producto.
      </Text>
    )
  }

  return (
    <View testID="allergen-warning" style={s.container}>
      {unchecked}
      {matchedAllergens.length > 0 && (
        <View style={s.row}>
          <Text style={s.icon}>⚠️</Text>
          <Text style={s.text}>
            <Text style={s.bold}>Alérgenos: </Text>
            {matchedAllergens.map((a) => `${allergenLabel(a)}${forWhom(a)}`).join(', ')}
          </Text>
        </View>
      )}
      {unmetDietary.length > 0 && (
        <View style={s.row}>
          <Text style={s.icon}>🚫</Text>
          <Text style={s.text}>
            <Text style={s.bold}>No cumple: </Text>
            {unmetDietary.map(dietLabel).join(', ')}
          </Text>
        </View>
      )}
      {unverifiedDietary.length > 0 && (
        <View style={s.row}>
          <Text style={s.icon}>ℹ️</Text>
          <Text style={s.text}>
            <Text style={s.bold}>Sin verificar: </Text>
            {unverifiedDietary.map(dietLabel).join(', ')} (la receta no lo indica)
          </Text>
        </View>
      )}
      {hasAllergies && (
        <Text testID="allergen-disclaimer" style={s.caveat}>
          Detección automática por nombre: verificá la etiqueta de cada producto.
        </Text>
      )}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: {
      backgroundColor: c.allergenSoft,
      borderLeftWidth: 3,
      borderLeftColor: c.allergen,
      borderRadius: 8,
      padding: 10,
      marginVertical: 8,
      gap: 4,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
    icon: { fontSize: 14 },
    text: { flex: 1, fontSize: 13, color: c.allergenInk, lineHeight: 18 },
    bold: { fontWeight: '700' },
    caveat: { fontSize: 12, color: c.allergenInk, fontStyle: 'italic', marginTop: 2 },
    note: { fontSize: 12, color: c.inkSoft, fontStyle: 'italic', marginVertical: 8 },
    unchecked: {
      fontSize: 13,
      color: c.warningInk,
      backgroundColor: c.warningSoft,
      borderRadius: 8,
      padding: 8,
      marginVertical: 8,
    },
  })
