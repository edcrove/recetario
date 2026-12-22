import { useState } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native'
import type { Ingredient } from '@recetario/shared'
import { displayIngredient, type DisplayMode } from '../utils/displayIngredient'
import { useThemeColors, type ThemeColors } from '../theme/tokens'

interface Props {
  ingredients: Ingredient[]
  baseServings: number
  targetServings: number
  mode?: DisplayMode
  /** A fixed palette from a screen that ignores the theme (cook mode is always dark). */
  colors?: ThemeColors
}

export function IngredientChecklist({
  ingredients,
  baseServings,
  targetServings,
  mode = 'cooking',
  colors: fixed,
}: Props) {
  const themed = useThemeColors()
  const colors = fixed ?? themed
  const s = makeStyles(colors)
  const [checked, setChecked] = useState<Set<number>>(new Set())

  const toggle = (i: number) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      {ingredients.map((ing, i) => {
        const done = checked.has(i)
        return (
          <TouchableOpacity
            key={i}
            testID={`ingredient-checklist-row-${i}`}
            style={s.row}
            onPress={() => toggle(i)}
            activeOpacity={0.7}
          >
            <View style={[s.checkbox, done && s.checkboxChecked]}>
              {done && <Text style={s.checkmark}>✓</Text>}
            </View>
            <Text style={[s.label, done && s.labelDone]}>
              {displayIngredient(ing, baseServings, targetServings, mode)}
            </Text>
          </TouchableOpacity>
        )
      })}
    </ScrollView>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { padding: 20 },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingVertical: 10,
      gap: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.sand,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: c.inkSoft,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 1,
    },
    checkboxChecked: { backgroundColor: c.sage, borderColor: c.sage },
    checkmark: { color: c.surface, fontSize: 14, fontWeight: '700' },
    label: { flex: 1, fontSize: 16, color: c.ink, lineHeight: 24 },
    labelDone: { color: c.inkSoft, textDecorationLine: 'line-through' },
  })
