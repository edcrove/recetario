import { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
} from 'react-native'
import { useQuery, useQueries, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { api } from '../../src/api/client'
import { ErrorState } from '../../src/components/ErrorState'
import { invalidateMenuWeek } from '../../src/utils/menuCache'
import type { MenuEntry, MenuSlot } from '@recetario/shared'
import {
  getWeekStart,
  addDays,
  dayTitle,
  localIsoDate,
  weekRangeLabel,
} from '../../src/utils/weekMath'
import { buildEntryMap } from '../../src/utils/menuLogic'
import { confirmAsync, notify } from '../../src/utils/platformAlert'
import { useIsViewer } from '../../src/hooks/useIsViewer'
import { useAuth } from '../../src/providers/AuthProvider'
import { ViewerNotice } from '../../src/components/ViewerNotice'
import { DayNutritionSummary } from '../../src/components/DayNutritionSummary'
import { AllergenBadge } from '../../src/components/AllergenBadge'
import { useThemeColors, fonts, type ThemeColors } from '../../src/theme/tokens'

const SLOTS: MenuSlot[] = ['Desayuno', 'Almuerzo', 'Merienda', 'Cena', 'Snacks/Otros']

export default function MenuWeekScreen() {
  const colors = useThemeColors()
  const s = makeStyles(colors)
  const router = useRouter()
  const queryClient = useQueryClient()
  // Viewers are read-only on the shared menu (the API 403s their writes) —
  // hide every mutation affordance so there are no dead buttons.
  const isViewer = useIsViewer()
  // The week shows every housemate's dishes, but the API only lets you change
  // your own (writes are owner-scoped): someone else's dish is read-only here.
  const { userId } = useAuth()
  const canEdit = (entry: MenuEntry) => !isViewer && entry.ownerId === userId
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()))
  // Open the current week at today, not at Monday (on a Sunday it was the last card)
  const scrollRef = useRef<ScrollView>(null)
  const todayY = useRef<number | null>(null)
  const scrolledFor = useRef<string | null>(null)
  const today = localIsoDate(new Date())
  const [editing, setEditing] = useState<MenuEntry | null>(null)
  const [editServings, setEditServings] = useState(1)

  const {
    data: entries = [],
    isLoading,
    isLoadingError,
    refetch,
  } = useQuery({
    queryKey: ['menu', weekStart],
    queryFn: () => api.menu.getWeek(weekStart),
  })

  const removeMutation = useMutation({
    mutationFn: ({ date, slot, recipeId }: { date: string; slot: string; recipeId: string }) =>
      api.menu.remove(date, slot, recipeId),
    onSuccess: () => invalidateMenuWeek(queryClient, weekStart),
    onError: () => notify('Error', 'No se pudo quitar la receta del menú.'),
  })

  const updateServingsMutation = useMutation({
    mutationFn: ({
      date,
      slot,
      recipeId,
      servings,
    }: {
      date: string
      slot: string
      recipeId: string
      servings: number
    }) => api.menu.updateServings(date, slot, recipeId, servings),
    onSuccess: () => {
      invalidateMenuWeek(queryClient, weekStart)
      setEditing(null)
    },
    onError: () => notify('Error', 'No se pudieron actualizar las porciones.'),
  })

  const statusMutation = useMutation({
    mutationFn: ({ entry, status }: { entry: MenuEntry; status: MenuEntry['status'] }) =>
      api.menu.setStatus(entry.date, entry.slot, entry.recipeId!, status),
    onSuccess: () => {
      invalidateMenuWeek(queryClient, weekStart)
      setEditing(null)
    },
    onError: () => notify('Error', 'No se pudo actualizar el estado.'),
  })

  const entryMap = buildEntryMap(entries)
  const currentWeek = getWeekStart(new Date())
  useEffect(() => {
    if (isLoading || weekStart !== currentWeek || scrolledFor.current === weekStart) return
    const id = setTimeout(() => {
      if (todayY.current === null) return
      scrolledFor.current = weekStart
      scrollRef.current?.scrollTo?.({ y: Math.max(0, todayY.current - 8), animated: false })
    }, 0)
    return () => clearTimeout(id)
  })

  // The week's dishes, loaded once each (and shared with the recipe screen's
  // cache), so every chip can warn about allergens for whoever eats at the table.
  const recipeIds = [...new Set((entries ?? []).flatMap((e) => (e.recipeId ? [e.recipeId] : [])))]
  const recipeQueries = useQueries({
    queries: recipeIds.map((id) => ({
      queryKey: ['recipe', id],
      queryFn: () => api.recipes.get(id),
      staleTime: 60_000,
    })),
  })
  const failedIds = new Set(recipeIds.filter((_, i) => recipeQueries[i]?.isError))
  const recipesById = new Map(
    recipeQueries.flatMap((q) => (q.data ? [[q.data.id, q.data] as const] : [])),
  )
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  function openEdit(entry: MenuEntry) {
    setEditing(entry)
    setEditServings(entry.servings)
  }

  if (isLoading)
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" />
      </View>
    )

  if (isLoadingError)
    return <ErrorState message="Error al cargar el menú" onRetry={() => void refetch()} />

  return (
    <ScrollView ref={scrollRef} style={s.container}>
      {/* Week nav */}
      <View style={s.nav}>
        <TouchableOpacity onPress={() => setWeekStart(addDays(weekStart, -7))} style={s.navBtn}>
          <Text style={s.navBtnText}>‹ Anterior</Text>
        </TouchableOpacity>
        <View style={s.weekLabelBox}>
          <Text testID="menu-week-label" style={s.weekLabel}>
            {weekRangeLabel(weekStart)}
          </Text>
          {weekStart !== currentWeek && (
            <TouchableOpacity
              testID="menu-this-week"
              accessibilityRole="button"
              style={s.thisWeekBtn}
              onPress={() => setWeekStart(currentWeek)}
            >
              <Text style={s.navBtnText}>Ir a esta semana</Text>
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity onPress={() => setWeekStart(addDays(weekStart, 7))} style={s.navBtn}>
          <Text style={s.navBtnText}>Siguiente ›</Text>
        </TouchableOpacity>
      </View>

      {isViewer && <ViewerNotice />}

      <TouchableOpacity
        style={s.shoppingBtn}
        onPress={() =>
          router.push({ pathname: '/menu/shopping-list', params: { weekStart } } as never)
        }
      >
        <Text style={s.shoppingBtnText}>🛒 Lista de compras</Text>
      </TouchableOpacity>

      {days.map((day) => (
        <View
          key={day}
          testID={`menu-day-${day}`}
          aria-current={day === today ? 'date' : undefined}
          onLayout={day === today ? (e) => (todayY.current = e.nativeEvent.layout.y) : undefined}
          style={[s.dayCard, day === today && s.dayCardToday]}
        >
          <Text style={[s.dayTitle, day === today && s.dayTitleToday]}>{dayTitle(day, today)}</Text>
          <DayNutritionSummary date={day} />
          {SLOTS.filter((slot) => (entryMap.get(`${day}::${slot}`) ?? []).length > 0).map(
            (slot) => {
              const slotEntries = entryMap.get(`${day}::${slot}`) ?? []
              return (
                <View key={slot} style={s.slotRow}>
                  <Text style={s.slotLabel}>{slot}</Text>
                  <View style={s.slotContent}>
                    {slotEntries.map((entry, i) =>
                      entry.recipeId ? (
                        <View key={entry.id} style={s.entryChip}>
                          <TouchableOpacity
                            testID={`menu-entry-${day}-${slot}-${entry.recipeId}`}
                            accessibilityRole="button"
                            accessibilityHint="Abre el plato: ver receta, cocinar o cambiar porciones"
                            style={s.entryChipInner}
                            onPress={() => openEdit(entry)}
                          >
                            <Text
                              style={[s.entryName, entry.status === 'skipped' && s.entrySkipped]}
                              numberOfLines={1}
                            >
                              {entry.status === 'cooked' ? '✓ ' : ''}
                              {entry.recipeName ?? 'Receta'}
                            </Text>
                            <Text style={s.entryServings}>{entry.servings} porc.</Text>
                            {/* Own line, so the pill never squeezes the dish name */}
                            <View style={s.entryBadgeLine}>
                              {recipesById.get(entry.recipeId) ? (
                                <AllergenBadge
                                  recipe={recipesById.get(entry.recipeId)!}
                                  showLabel
                                />
                              ) : failedIds.has(entry.recipeId) ? (
                                <Text style={s.entryUnchecked}>
                                  ⚠️ No pudimos revisar alérgenos
                                </Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                          {canEdit(entry) && (
                            <TouchableOpacity
                              testID={`menu-remove-${day}-${slot}-${entry.recipeId}`}
                              accessibilityRole="button"
                              accessibilityLabel="Quitar del menú"
                              style={s.removeChipBtn}
                              onPress={async () => {
                                const ok = await confirmAsync(
                                  'Quitar del menú',
                                  `¿Quitar "${entry.recipeName ?? 'Receta'}" de ${slot.toLowerCase()}?`,
                                )
                                if (ok)
                                  removeMutation.mutate({
                                    date: day,
                                    slot,
                                    recipeId: entry.recipeId!,
                                  })
                              }}
                            >
                              <Text style={s.removeChipText}>✕</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ) : (
                        // Recipe was deleted since this entry was planned — show the
                        // title snapshot read-only instead of losing the entry.
                        <View key={`orphan-${i}`} style={[s.entryChip, s.entryChipOrphan]}>
                          <Text style={s.entryName} numberOfLines={1}>
                            {entry.recipeName ?? 'Receta eliminada'} (eliminada)
                          </Text>
                        </View>
                      ),
                    )}
                    {!isViewer && (
                      <TouchableOpacity
                        testID={`menu-add-${day}-${slot}`}
                        style={s.addSlotBtn}
                        onPress={() =>
                          router.push({
                            pathname: '/menu/pick',
                            params: { date: day, slot, weekStart },
                          } as never)
                        }
                      >
                        <Text style={s.addSlotText}>+ Agregar</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )
            },
          )}
          {/* Empty meals collapse into one row of quick adds instead of five empty rows */}
          {!isViewer && (
            <View style={s.quickAddRow}>
              {SLOTS.filter((slot) => (entryMap.get(`${day}::${slot}`) ?? []).length === 0).map(
                (slot) => (
                  <TouchableOpacity
                    key={slot}
                    testID={`menu-add-${day}-${slot}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Agregar ${slot.toLowerCase()} el ${dayTitle(day, today)}`}
                    style={s.quickAddChip}
                    onPress={() =>
                      router.push({
                        pathname: '/menu/pick',
                        params: { date: day, slot, weekStart },
                      } as never)
                    }
                  >
                    <Text style={s.addSlotText}>+ {slot}</Text>
                  </TouchableOpacity>
                ),
              )}
            </View>
          )}
        </View>
      ))}

      {/* Edit servings modal */}
      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>{editing?.recipeName ?? 'Receta'}</Text>
            {editing?.recipeId && recipesById.get(editing.recipeId) && (
              <AllergenBadge recipe={recipesById.get(editing.recipeId)!} showLabel />
            )}
            {editing?.recipeId && (
              <View style={s.statusRow}>
                <TouchableOpacity
                  testID="menu-modal-view"
                  style={s.statusBtn}
                  onPress={() => {
                    const id = editing.recipeId!
                    setEditing(null)
                    router.push(`/recipe/${id}` as never)
                  }}
                >
                  <Text style={s.statusBtnText}>Ver receta</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="menu-modal-cook"
                  style={s.statusBtn}
                  onPress={() => {
                    const id = editing.recipeId!
                    setEditing(null)
                    router.push(`/recipe/${id}/cook` as never)
                  }}
                >
                  <Text style={s.statusBtnText}>Iniciar cocina</Text>
                </TouchableOpacity>
              </View>
            )}
            {editing && !canEdit(editing) && (
              <Text style={s.modalSub}>
                {isViewer
                  ? 'Podés verlo, pero no cambiar el menú.'
                  : 'Lo planificó otra persona del hogar: solo ella puede cambiarlo.'}
              </Text>
            )}
            {editing && canEdit(editing) && <Text style={s.modalSub}>Porciones</Text>}
            {editing && canEdit(editing) && (
              <View style={s.servingsRow}>
                <TouchableOpacity
                  style={s.servingsBtn}
                  onPress={() => setEditServings((v) => Math.max(1, v - 1))}
                >
                  <Text style={s.servingsBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={s.servingsValue}>{editServings}</Text>
                <TouchableOpacity
                  style={s.servingsBtn}
                  onPress={() => setEditServings((v) => v + 1)}
                >
                  <Text style={s.servingsBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={s.modalActions}>
              {editing && canEdit(editing) && (
                <>
                  <TouchableOpacity
                    testID="menu-modal-save"
                    style={s.modalSaveBtn}
                    disabled={updateServingsMutation.isPending}
                    onPress={() => {
                      if (!editing?.recipeId) return
                      updateServingsMutation.mutate({
                        date: editing.date,
                        slot: editing.slot,
                        recipeId: editing.recipeId,
                        servings: editServings,
                      })
                    }}
                  >
                    <Text style={s.modalSaveBtnText}>
                      {updateServingsMutation.isPending ? 'Guardando…' : 'Guardar'}
                    </Text>
                  </TouchableOpacity>
                  {editing?.recipeId && (
                    <View style={s.statusRow}>
                      {(
                        [
                          ['cooked', '✓ Cocinada'],
                          ['skipped', 'No se hizo'],
                          ['planned', 'Planificada'],
                        ] as const
                      )
                        .filter(([st]) => st !== (editing.status ?? 'planned'))
                        .map(([st, label]) => (
                          <TouchableOpacity
                            key={st}
                            testID={`menu-modal-status-${st}`}
                            style={s.statusBtn}
                            disabled={statusMutation.isPending}
                            onPress={() => statusMutation.mutate({ entry: editing, status: st })}
                          >
                            <Text style={s.statusBtnText}>{label}</Text>
                          </TouchableOpacity>
                        ))}
                    </View>
                  )}
                  <TouchableOpacity
                    testID="menu-modal-delete"
                    style={s.modalDeleteBtn}
                    onPress={async () => {
                      if (!editing?.recipeId) return
                      const ok = await confirmAsync(
                        'Quitar del menú',
                        `¿Quitar "${editing.recipeName ?? 'Receta'}" de ${editing.slot.toLowerCase()}?`,
                      )
                      if (!ok) return
                      removeMutation.mutate({
                        date: editing.date,
                        slot: editing.slot,
                        recipeId: editing.recipeId,
                      })
                      setEditing(null)
                    }}
                  >
                    <Text style={s.modalDeleteBtnText}>Eliminar del menú</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity
                testID="menu-modal-close"
                style={s.modalCancelBtn}
                onPress={() => setEditing(null)}
              >
                <Text style={s.modalCancelBtnText}>
                  {editing && canEdit(editing) ? 'Cancelar' : 'Cerrar'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface },
    center: { flex: 1, backgroundColor: c.paper, justifyContent: 'center', alignItems: 'center' },
    errorText: { color: c.danger },
    nav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.line,
    },
    navBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12 },
    navBtnText: { color: c.terracotta, fontWeight: '600' },
    weekLabel: { fontWeight: '600', fontSize: 15, fontFamily: fonts.display, color: c.ink },
    shoppingBtn: {
      margin: 12,
      padding: 12,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.inkSoft,
      borderRadius: 8,
      alignItems: 'center',
    },
    shoppingBtnText: { color: c.ink, fontWeight: '700' },
    dayCard: {
      marginHorizontal: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 8,
      overflow: 'hidden',
    },
    dayCardToday: { borderColor: c.terracotta, borderWidth: 2 },
    dayTitleToday: { backgroundColor: c.terracottaSoft, color: c.terracotta },
    dayTitle: {
      backgroundColor: c.sand,
      padding: 10,
      fontWeight: '700',
      fontSize: 14,
      textTransform: 'capitalize',
      fontFamily: fonts.display,
      color: c.ink,
    },
    slotRow: {
      flexDirection: 'row',
      padding: 10,
      borderTopWidth: 1,
      borderTopColor: c.sand,
      gap: 8,
      alignItems: 'flex-start',
    },
    slotLabel: { width: 80, fontSize: 12, color: c.inkSoft, flexShrink: 0, paddingTop: 4 },
    slotContent: { flex: 1, gap: 4 },
    entryBadgeLine: { flexBasis: '100%' },
    entryUnchecked: { fontSize: 12, color: c.inkSoft },
    quickAddRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      padding: 10,
      borderTopWidth: 1,
      borderTopColor: c.line,
    },
    quickAddChip: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.surface,
    },
    weekLabelBox: { alignItems: 'center' },
    thisWeekBtn: { minHeight: 44, justifyContent: 'center' },
    entryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.terracottaSoft,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: c.line,
      paddingLeft: 10,
      paddingVertical: 6,
      gap: 4,
    },
    entryChipOrphan: {
      backgroundColor: c.sand,
      borderColor: c.line,
      paddingVertical: 8,
      paddingRight: 10,
    },
    entryChipInner: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
    },
    entryName: { flex: 1, fontSize: 13, fontWeight: '600', color: c.terracotta },
    entrySkipped: { color: c.inkSoft, textDecorationLine: 'line-through' },
    statusRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
    statusBtn: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 10,
      backgroundColor: c.sageSoft,
    },
    statusBtnText: { color: c.ink, fontWeight: '600' },
    entryServings: { fontSize: 11, color: c.terracotta, fontWeight: '500' },
    removeChipBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    removeChipText: { color: c.danger, fontWeight: '700', fontSize: 16 },
    addSlotBtn: { minHeight: 44, justifyContent: 'center' },
    addSlotText: { color: c.terracotta, fontSize: 13 },
    // Modal
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    modalCard: {
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 24,
      width: '100%',
      maxWidth: 360,
      gap: 12,
    },
    modalTitle: { fontSize: 17, fontWeight: '700', color: c.ink, fontFamily: fonts.display },
    modalSub: { fontSize: 13, color: c.inkSoft },
    servingsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
    servingsBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.sand,
      justifyContent: 'center',
      alignItems: 'center',
    },
    servingsBtnText: { fontSize: 22, color: c.ink },
    servingsValue: {
      fontSize: 28,
      fontWeight: '800',
      color: c.ink,
      minWidth: 40,
      textAlign: 'center',
    },
    modalActions: { gap: 8, marginTop: 4 },
    modalSaveBtn: {
      backgroundColor: c.terracotta,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    modalSaveBtnText: { color: c.surface, fontWeight: '700' },
    modalDeleteBtn: {
      borderWidth: 1,
      borderColor: c.danger,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    modalDeleteBtnText: { color: c.danger, fontWeight: '600' },
    modalCancelBtn: { paddingVertical: 10, alignItems: 'center' },
    modalCancelBtnText: { color: c.inkSoft },
  })
