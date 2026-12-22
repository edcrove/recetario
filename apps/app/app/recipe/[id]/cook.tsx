import { useState, useCallback, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  TextInput,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../../src/api/client'
import { ErrorState } from '../../../src/components/ErrorState'
import { useCookTimers, formatTime } from '../../../src/hooks/useStepTimer'
import { AllergenWarning } from '../../../src/components/AllergenWarning'
import { stepTimerSeconds } from '../../../src/utils/stepTime'
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { IngredientChecklist } from '../../../src/components/IngredientChecklist'
import {
  onStepTimerComplete,
  startSpeech,
  stopSpeech,
  timerDoneMessage,
} from '../../../src/utils/cookEffects'
import { addFinishedStep, cookModeNav, dismissFinishedStep } from '../../../src/utils/cookModeNav'
import { confirmAsync, notify } from '../../../src/utils/platformAlert'
import type { DisplayMode } from '../../../src/utils/displayIngredient'
import { darkColors, fonts, type ThemeColors } from '../../../src/theme/tokens'

export default function CookModeScreen() {
  // Cook mode is warm-black in both themes: readable from a distance, easy on
  // the eyes in a dim kitchen (Cocina cálida spec)
  const colors = darkColors
  const s = makeStyles(colors)
  const params = useLocalSearchParams<{ id: string; servings?: string; mode?: string }>()
  const id = params.id
  const router = useRouter()
  const queryClient = useQueryClient()
  const [stepIndex, setStepIndex] = useState(0)
  const [tab, setTab] = useState<'steps' | 'ingredients'>('steps')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [showRating, setShowRating] = useState(false)
  const [rating, setRating] = useState<number | null>(null)
  const [ratingNote, setRatingNote] = useState('')
  const [finishedSteps, setFinishedSteps] = useState<number[]>([])

  const {
    data: recipe,
    isLoading,
    isLoadingError,
    refetch,
  } = useQuery({
    queryKey: ['recipe', id],
    queryFn: () => api.recipes.get(id),
  })

  const targetServings = Number(params.servings) > 0 ? Number(params.servings) : recipe?.servings

  // Skipping the rating still records the session (rating null): unrated cooks
  // count for history and stats.
  const logSessionMutation = useMutation({
    mutationFn: (rated: boolean) =>
      api.cookSessions.log({
        recipeId: id,
        rating: rated ? (rating ?? undefined) : null,
        notes: rated ? ratingNote.trim() || undefined : undefined,
        servings: targetServings,
        source: 'app',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cook-sessions', id] })
      void queryClient.invalidateQueries({ queryKey: ['cook-stats'] })
      setShowRating(false)
      leave()
    },
    onError: () => notify('Error', 'No se pudo guardar la sesión de cocina.'),
  })

  useEffect(() => {
    void activateKeepAwakeAsync()
    return () => {
      void deactivateKeepAwake()
      // Leaving cook mode by any route (✕, finish, browser back) silences it.
      stopSpeech()
    }
  }, [])

  function leave() {
    if (router.canGoBack()) router.back()
    else router.replace(`/recipe/${id}`)
  }

  const steps = recipe?.steps ?? []
  const current = steps[stepIndex]

  const toggleSpeech = useCallback(() => {
    if (isSpeaking) {
      stopSpeech()
      setIsSpeaking(false)
    } else if (current?.text) {
      const started = startSpeech(
        current.text,
        () => setIsSpeaking(false),
        () => setIsSpeaking(false),
        () => setIsSpeaking(false),
      )
      if (started) setIsSpeaking(true)
    }
  }, [isSpeaking, current?.text])

  useEffect(() => {
    stopSpeech()
    setIsSpeaking(false)
  }, [stepIndex])

  const handleTimerComplete = useCallback((step: number) => {
    onStepTimerComplete(step)
    setFinishedSteps((prev) => addFinishedStep(prev, step))
  }, [])

  const timers = useCookTimers(handleTimerComplete)
  // A step's own duration, else the time its text names ("hornear 25 minutos")
  const stepSeconds = current ? stepTimerSeconds(current) : null
  const { secondsLeft, isRunning, started } = timers.view(stepIndex, stepSeconds)
  const otherRunning = timers.running.filter((t) => t.step !== stepIndex)

  async function requestExit() {
    if (stepIndex > 0 || timers.running.length > 0) {
      const ok = await confirmAsync(
        '¿Salir del modo cocina?',
        'Vas a perder el paso en el que estás y los timers en marcha.',
      )
      if (!ok) return
    }
    leave()
  }

  const mode: DisplayMode =
    params.mode === 'metric' || params.mode === 'imperial' ? params.mode : 'cooking'

  if (isLoading)
    return (
      <SafeAreaView style={s.container}>
        <ActivityIndicator size="large" style={s.loader} />
      </SafeAreaView>
    )

  // Not "Esta receta no tiene pasos": that would be wrong when the load failed
  if (isLoadingError)
    return <ErrorState message="No se pudo cargar la receta." onRetry={() => void refetch()} />

  const total = steps.length
  const { isFirst, isLast, actionLabel } = cookModeNav(total, stepIndex)

  const goTo = (index: number) => setStepIndex(index)

  if (total === 0)
    return (
      <SafeAreaView style={s.container}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Salir del modo cocina"
          style={s.closeBtn}
          onPress={leave}
        >
          <Text style={s.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <View style={s.center}>
          <Text style={s.emptyText}>Esta receta no tiene pasos.</Text>
        </View>
      </SafeAreaView>
    )

  return (
    <SafeAreaView style={s.container}>
      {/* Light icons over the always-dark cook screen */}
      <StatusBar barStyle="light-content" />
      <View style={s.topBar}>
        <TouchableOpacity
          testID="cook-exit"
          accessibilityRole="button"
          accessibilityLabel="Salir del modo cocina"
          style={s.closeBtn}
          onPress={() => void requestExit()}
        >
          <Text style={s.closeBtnText}>✕</Text>
        </TouchableOpacity>
        <Text style={s.counter}>
          {tab === 'steps' ? `Paso ${stepIndex + 1} / ${total}` : 'Ingredientes'}
        </Text>
        {tab === 'steps' ? (
          <TouchableOpacity
            testID="cook-speech-toggle"
            accessibilityRole="button"
            accessibilityLabel={isSpeaking ? 'Dejar de leer' : 'Leer el paso en voz alta'}
            style={s.closeBtn}
            onPress={toggleSpeech}
          >
            <Text style={[s.closeBtnText, isSpeaking && s.speakingIcon]}>
              {isSpeaking ? '🔊' : '🔈'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={s.closePlaceholder} />
        )}
      </View>

      {finishedSteps.map((step) => (
        <View
          key={step}
          testID={`cook-timer-done-${step}`}
          role="alert"
          aria-live="assertive"
          style={s.doneBanner}
        >
          <Text style={s.doneBannerText}>⏰ {timerDoneMessage(step)}</Text>
          {step !== stepIndex && (
            <TouchableOpacity
              testID={`cook-timer-done-goto-${step}`}
              style={s.doneBannerBtn}
              onPress={() => {
                setTab('steps')
                goTo(step)
                setFinishedSteps((prev) => dismissFinishedStep(prev, step))
              }}
            >
              <Text style={s.doneBannerBtnText}>Ver paso</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            testID={`cook-timer-done-dismiss-${step}`}
            accessibilityLabel="Cerrar aviso"
            style={s.doneBannerBtn}
            onPress={() => setFinishedSteps((prev) => dismissFinishedStep(prev, step))}
          >
            <Text style={s.doneBannerBtnText}>OK</Text>
          </TouchableOpacity>
        </View>
      ))}

      {otherRunning.length > 0 && (
        <View style={s.runningRow}>
          {otherRunning.map((t) => (
            <TouchableOpacity
              key={t.step}
              testID={`cook-running-timer-${t.step}`}
              style={s.runningChip}
              onPress={() => {
                setTab('steps')
                goTo(t.step)
              }}
            >
              <Text style={s.runningChipText}>
                ⏱ Paso {t.step + 1} · {formatTime(t.secondsLeft)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={s.tabBar}>
        {(['steps', 'ingredients'] as const).map((t) => (
          <TouchableOpacity
            key={t}
            testID={`cook-tab-${t}`}
            style={[s.tabBtn, tab === t && s.tabBtnActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[s.tabBtnText, tab === t && s.tabBtnTextActive]}>
              {t === 'steps' ? 'Pasos' : 'Ingredientes'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Same allergy notice as the recipe screen, on both tabs: cooks often only open this one */}
      {recipe && (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <AllergenWarning recipe={recipe} />
        </View>
      )}

      {tab === 'ingredients' ? (
        <View style={{ flex: 1 }}>
          <IngredientChecklist
            ingredients={recipe?.ingredients ?? []}
            baseServings={recipe?.servings ?? 1}
            targetServings={targetServings ?? 1}
            mode={mode}
            colors={colors}
          />
        </View>
      ) : (
        <View style={s.body}>
          <Text style={s.stepText}>{current?.text}</Text>

          {stepSeconds != null && (
            <View style={s.timerRow}>
              <Text testID="cook-timer" style={[s.timerChip, secondsLeft === 0 && s.timerChipDone]}>
                {formatTime(secondsLeft)}
              </Text>
              <TouchableOpacity
                testID="cook-timer-toggle"
                style={s.timerBtn}
                onPress={() => timers.toggle(stepIndex, stepSeconds)}
              >
                <Text style={s.timerBtnText}>
                  {isRunning ? 'Pausar' : started ? 'Reanudar' : 'Iniciar'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="cook-timer-reset"
                accessibilityRole="button"
                accessibilityLabel="Reiniciar timer"
                style={s.timerBtn}
                onPress={() => timers.reset(stepIndex)}
              >
                <Text style={s.timerBtnText}>↺</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <View style={s.nav}>
        <TouchableOpacity
          testID="cook-prev"
          style={[s.navBtn, isFirst && s.navBtnDisabled]}
          onPress={() => goTo(stepIndex - 1)}
          disabled={isFirst}
        >
          <Text style={[s.navBtnText, isFirst && s.navBtnTextDisabled]}>Anterior</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID={isLast ? 'cook-finish' : 'cook-next'}
          style={[s.navBtn, s.navBtnPrimary]}
          onPress={() => (isLast ? setShowRating(true) : goTo(stepIndex + 1))}
        >
          <Text style={[s.navBtnText, s.navBtnTextPrimary]}>{actionLabel}</Text>
        </TouchableOpacity>
      </View>

      {/* Rating modal shown after finishing */}
      <Modal
        visible={showRating}
        transparent
        animationType="slide"
        onRequestClose={() => setShowRating(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>¿Cómo salió?</Text>
            <Text style={s.modalSub}>Calificá esta sesión de cocina</Text>

            <View style={s.stars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  testID={`cook-rating-star-${star}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${star} de 5`}
                  accessibilityState={{ selected: rating === star }}
                  style={s.starBtn}
                  onPress={() => setRating(star)}
                >
                  <Text style={[s.star, rating !== null && star <= rating && s.starActive]}>★</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              placeholderTextColor={colors.inkSoft}
              style={s.noteInput}
              placeholder="Agregar nota (opcional)"
              value={ratingNote}
              maxLength={1000}
              onChangeText={setRatingNote}
              multiline
            />

            <TouchableOpacity
              testID="cook-rating-save"
              style={[s.modalBtn, logSessionMutation.isPending && s.modalBtnDisabled]}
              disabled={logSessionMutation.isPending}
              onPress={() => logSessionMutation.mutate(true)}
            >
              <Text style={s.modalBtnText}>
                {logSessionMutation.isPending ? 'Guardando…' : 'Guardar y terminar'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="cook-rating-skip"
              style={s.skipBtn}
              disabled={logSessionMutation.isPending}
              onPress={() => logSessionMutation.mutate(false)}
            >
              <Text style={s.skipText}>Terminar sin calificar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="cook-rating-back"
              style={s.skipBtn}
              disabled={logSessionMutation.isPending}
              onPress={() => setShowRating(false)}
            >
              <Text style={s.skipText}>Seguir cocinando</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    doneBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: c.danger,
    },
    doneBannerText: { flex: 1, color: c.surface, fontWeight: '700', fontSize: 15 },
    doneBannerBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: c.surface,
    },
    doneBannerBtnText: { color: c.danger, fontWeight: '700', fontSize: 13 },
    runningRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16 },
    runningChip: {
      backgroundColor: c.terracotta,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    runningChipText: { color: c.terracottaInk, fontWeight: '700', fontSize: 13 },
    container: { flex: 1, backgroundColor: c.surface },
    loader: { flex: 1 },
    center: {
      flex: 1,
      backgroundColor: c.paper,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    emptyText: { fontSize: 16, color: c.inkSoft, textAlign: 'center' },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.sand,
    },
    closeBtn: { padding: 8 },
    closeBtnText: { fontSize: 20, color: c.inkSoft },
    speakingIcon: { color: c.terracotta },
    closePlaceholder: { width: 36 },
    counter: { fontSize: 15, fontWeight: '600', color: c.ink },
    body: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: 32,
      paddingVertical: 24,
    },
    tabBar: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: c.sand,
    },
    tabBtn: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabBtnActive: { borderBottomColor: c.terracotta },
    tabBtnText: { fontSize: 14, fontWeight: '600', color: c.inkSoft },
    tabBtnTextActive: { color: c.terracotta },
    stepText: { fontFamily: fonts.display, fontSize: 30, lineHeight: 40, color: c.ink },
    timerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 28,
      gap: 10,
    },
    timerChip: {
      fontSize: 28,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
      color: c.terracotta,
      minWidth: 80,
    },
    timerChipDone: { color: c.danger },
    timerBtn: {
      paddingHorizontal: 16,
      minHeight: 44,
      minWidth: 44,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.sand,
      borderRadius: 8,
    },
    timerBtnText: { fontSize: 14, fontWeight: '600', color: c.ink },
    nav: {
      flexDirection: 'row',
      gap: 12,
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: c.sand,
    },
    navBtn: {
      flex: 1,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
      backgroundColor: c.sand,
    },
    navBtnDisabled: { opacity: 0.35 },
    navBtnPrimary: { backgroundColor: c.terracotta },
    navBtnText: { fontSize: 16, fontWeight: '600', color: c.ink },
    navBtnTextDisabled: { color: c.inkSoft },
    navBtnTextPrimary: { color: c.surface },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalCard: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 28,
      paddingBottom: 40,
    },
    modalTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: c.ink,
      textAlign: 'center',
      marginBottom: 4,
      fontFamily: fonts.display,
    },
    modalSub: { fontSize: 14, color: c.inkSoft, textAlign: 'center', marginBottom: 20 },
    stars: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
    starBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    star: { fontSize: 40, color: c.inkSoft },
    starActive: { color: c.warning },
    noteInput: {
      borderWidth: 1,
      borderColor: c.inkSoft,
      borderRadius: 10,
      padding: 12,
      fontSize: 15,
      minHeight: 72,
      textAlignVertical: 'top',
      marginBottom: 16,
      backgroundColor: c.surface,
      color: c.ink,
    },
    modalBtn: {
      backgroundColor: c.terracotta,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: 'center',
      marginBottom: 10,
    },
    modalBtnDisabled: { opacity: 0.6 },
    modalBtnText: { color: c.surface, fontSize: 16, fontWeight: '700' },
    skipBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
    skipText: { color: c.inkSoft, fontSize: 14 },
  })
