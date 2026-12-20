import { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { safeBack } from '../../src/utils/safeBack'
import { api } from '../../src/api/client'
import { ErrorState } from '../../src/components/ErrorState'
import { invalidateMenuWeek } from '../../src/utils/menuCache'
import { fetchAllRecipes } from '../../src/utils/allRecipes'
import { formatDate } from '../../src/utils/weekMath'
import { notify } from '../../src/utils/platformAlert'
import { AllergenBadge } from '../../src/components/AllergenBadge'
import type { Recipe, RecipeDifficulty } from '@recetario/shared'
import { macroStrip } from '../../src/utils/macroStrip'
import { pickProjection, sameSlot } from '../../src/utils/nutritionGoals'
import { useProfile } from '../../src/hooks/useProfile'
import {
  DIFFICULTIES,
  TIME_FILTERS,
  formatTimeDifficulty,
  filterByTimeDifficulty,
} from '../../src/utils/recipeMeta'
import { useThemeColors, fonts, type ThemeColors } from '../../src/theme/tokens'

export default function PickRecipeScreen() {
  const colors = useThemeColors()
  const styles = makeStyles(colors)
  const router = useRouter()
  const queryClient = useQueryClient()
  const { date, slot, weekStart } = useLocalSearchParams<{
    date: string
    slot: string
    weekStart: string
  }>()
  const [query, setQuery] = useState('')
  // Starts at the profile's "Porciones por defecto" until the user changes it
  const { data: profile } = useProfile()
  const [pickedServings, setServings] = useState<number | null>(null)
  const servings = pickedServings ?? profile?.preferredServings ?? 2
  const [maxTotalTime, setMaxTotalTime] = useState<number | null>(null)
  const [difficulty, setDifficulty] = useState<RecipeDifficulty | null>(null)

  const {
    data: recipes = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['recipes', query],
    queryFn: () =>
      query.trim() ? api.recipes.search({ q: query }) : fetchAllRecipes(api.recipes.list),
  })

  // Goal preview: where the slot (or the day) lands if this recipe is added
  const targets = profile?.nutritionTargets ?? null
  const { data: day } = useQuery({
    queryKey: ['day-nutrition', date],
    // enabled guarantees a date
    queryFn: () => api.menu.dayNutrition(date as string),
    enabled: !!date && !!targets,
  })
  const dayCalories = day?.totals.calories ?? 0
  const mealCalories =
    day?.byMeal.find((m) => sameSlot(m.mealCategory, slot ?? ''))?.totals.calories ?? 0
  const projectionColor = {
    ok: colors.sage,
    over: colors.terracotta,
    under: colors.inkSoft,
    none: colors.inkSoft,
  } as const

  const visibleRecipes = filterByTimeDifficulty(recipes, {
    ...(maxTotalTime != null && { maxTotalTime }),
    ...(difficulty != null && { difficulty }),
  })

  const addMutation = useMutation({
    mutationFn: (recipe: Recipe) =>
      api.menu.add({
        date: date ?? '',
        slot: slot ?? '',
        recipeId: recipe.id ?? '',
        servings,
      }),
    onSuccess: () => {
      invalidateMenuWeek(queryClient, weekStart)
      safeBack(router, '/menu')
    },
    onError: () => notify('Error', 'No se pudo agregar la receta al menú.'),
  })

  // Not "No hay recetas aún": that would be wrong when the load just failed
  if (error)
    return (
      <ErrorState message="No se pudieron cargar tus recetas." onRetry={() => void refetch()} />
    )

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text testID="pick-header-slot-date" style={styles.subtitle}>
          {[slot, date ? formatDate(date) : null].filter(Boolean).join(' · ') || 'Elegí una receta'}
        </Text>
        <View style={styles.servingsRow}>
          <Text style={styles.servingsLabel}>Porciones:</Text>
          <TouchableOpacity
            style={styles.servingsBtn}
            onPress={() => setServings(Math.max(1, servings - 1))}
          >
            <Text style={styles.servingsBtnText}>−</Text>
          </TouchableOpacity>
          <Text testID="pick-servings" style={styles.servingsValue}>
            {servings}
          </Text>
          <TouchableOpacity style={styles.servingsBtn} onPress={() => setServings(servings + 1)}>
            <Text style={styles.servingsBtnText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TextInput
        placeholderTextColor={colors.inkSoft}
        style={styles.search}
        placeholder="Buscar receta..."
        value={query}
        onChangeText={setQuery}
        clearButtonMode="while-editing"
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterRow}
      >
        {TIME_FILTERS.map((tf) => (
          <TouchableOpacity
            key={tf.maxTotalTime}
            testID={`pick-filter-time-${tf.maxTotalTime}`}
            style={[styles.filterChip, maxTotalTime === tf.maxTotalTime && styles.filterChipActive]}
            onPress={() =>
              setMaxTotalTime(maxTotalTime === tf.maxTotalTime ? null : tf.maxTotalTime)
            }
          >
            <Text
              style={[
                styles.filterChipText,
                maxTotalTime === tf.maxTotalTime && styles.filterChipTextActive,
              ]}
            >
              {tf.label}
            </Text>
          </TouchableOpacity>
        ))}
        {DIFFICULTIES.map((d) => (
          <TouchableOpacity
            key={d}
            testID={`pick-filter-difficulty-${d}`}
            style={[styles.filterChip, difficulty === d && styles.filterChipActive]}
            onPress={() => setDifficulty(difficulty === d ? null : d)}
          >
            <Text style={[styles.filterChipText, difficulty === d && styles.filterChipTextActive]}>
              {d}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <FlatList
          data={visibleRecipes}
          keyExtractor={(item: Recipe) => item.id ?? item.title}
          renderItem={({ item }: { item: Recipe }) => (
            <TouchableOpacity
              testID={`pick-recipe-${item.id}`}
              style={styles.card}
              onPress={() => addMutation.mutate(item)}
              disabled={addMutation.isPending}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <AllergenBadge recipe={item} showLabel />
              </View>
              <Text style={styles.cardMeta}>
                {item.category} · {item.servings} porc. base
              </Text>
              {formatTimeDifficulty(item) ? (
                <Text testID={`pick-meta-${item.id}`} style={styles.cardTimeMeta}>
                  {formatTimeDifficulty(item)}
                </Text>
              ) : null}
              {macroStrip(item.nutrition) ? (
                <Text style={styles.cardMacros}>{macroStrip(item.nutrition)}</Text>
              ) : null}
              {(() => {
                const projection = pickProjection({
                  slot: slot ?? '',
                  recipeCalories: item.nutrition?.calories,
                  dayCalories,
                  mealCalories,
                  // Until the day loads the totals are unknown, not zero
                  targets: day ? targets : null,
                })
                return projection ? (
                  <Text
                    testID={`pick-projection-${item.id}`}
                    data-status={projection.status}
                    style={[styles.cardProjection, { color: projectionColor[projection.status] }]}
                  >
                    {projection.text}
                  </Text>
                ) : null
              })()}
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>{query ? 'Sin resultados' : 'No hay recetas aún'}</Text>
          }
        />
      )}

      {addMutation.isError && <Text style={styles.errorText}>Error al agregar al menú</Text>}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface },
    cardProjection: { fontSize: 12, fontWeight: '600', marginTop: 4 },
    center: { flex: 1, backgroundColor: c.paper, justifyContent: 'center', alignItems: 'center' },
    header: { padding: 16, borderBottomWidth: 1, borderBottomColor: c.line },
    subtitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: c.ink },
    servingsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    servingsLabel: { fontSize: 14, color: c.inkSoft, flex: 1 },
    servingsBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.sand,
      justifyContent: 'center',
      alignItems: 'center',
    },
    servingsBtnText: { fontSize: 20, color: c.ink, lineHeight: 22 },
    servingsValue: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      minWidth: 28,
      textAlign: 'center',
    },
    search: {
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 8,
      padding: 10,
      margin: 12,
      fontSize: 16,
      color: c.ink,
    },
    card: {
      padding: 16,
      borderRadius: 8,
      backgroundColor: c.surface,
      marginHorizontal: 12,
      marginBottom: 8,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: {
      fontSize: 17,
      fontWeight: '600',
      flex: 1,
      fontFamily: fonts.display,
      color: c.ink,
    },
    cardMeta: { color: c.inkSoft, marginTop: 4, fontSize: 13 },
    cardTimeMeta: {
      color: c.ink,
      marginTop: 3,
      fontSize: 13,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    cardMacros: { color: c.sage, marginTop: 3, fontSize: 12, fontVariant: ['tabular-nums'] },
    filterScroll: { marginHorizontal: 12, marginBottom: 4, flexGrow: 0, flexShrink: 0 },
    filterRow: { gap: 6, paddingHorizontal: 2 },
    filterChip: {
      paddingHorizontal: 14,
      height: 40,
      justifyContent: 'center',
      borderRadius: 20,
      backgroundColor: c.sand,
      borderWidth: 1,
      borderColor: c.line,
    },
    filterChipActive: { backgroundColor: c.terracotta, borderColor: c.terracotta },
    filterChipText: { fontSize: 14, color: c.ink, fontWeight: '600' },
    filterChipTextActive: { color: c.terracottaInk, fontWeight: '700' },
    empty: { textAlign: 'center', color: c.inkSoft, marginTop: 40 },
    errorText: { color: c.danger, textAlign: 'center', padding: 12 },
  })
