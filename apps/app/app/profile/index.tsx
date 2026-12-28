import { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ALLERGENS,
  ALLERGEN_LABELS,
  DEFAULT_NUTRITION_TARGETS,
  type Allergen,
  type Profile,
} from '@recetario/shared'
import { api } from '../../src/api/client'
import { downloadJson } from '../../src/utils/downloadJson'
import { localIsoDate } from '../../src/utils/weekMath'
import { ErrorState } from '../../src/components/ErrorState'
import { useAuth } from '../../src/providers/AuthProvider'
import { useProfile, PROFILE_QUERY_KEY } from '../../src/hooks/useProfile'
import {
  withDailyTarget,
  withMealCalories,
  type DailyTargetField,
} from '../../src/utils/profileTargets'
import { confirmAsync, notify } from '../../src/utils/platformAlert'
import { apiErrorMessage } from '../../src/utils/apiError'
import { canChangePassword, passwordChangeError } from '../../src/utils/passwordChange'
import { refreshAfter } from '../../src/utils/menuCache'
import { DIETARY_LABELS } from '../../src/utils/allergenCheck'
import { useThemeColors, fonts, type ThemeColors } from '../../src/theme/tokens'
import { useThemeContext } from '../../src/theme/themeContext'
import type { ThemePreference } from '../../src/theme/themeContext'

type ProfilePatch = Parameters<typeof api.auth.updateProfile>[0]

const DIETARY_OPTIONS = [
  'vegano',
  'vegetariano',
  'sin-gluten',
  'sin-lactosa',
  'keto',
  'paleo',
] as const

type DietaryOption = (typeof DIETARY_OPTIONS)[number]

export default function ProfileScreen() {
  const colors = useThemeColors()
  const s = makeStyles(colors)
  const themeCtx = useThemeContext()
  const router = useRouter()
  const { signOut, signIn } = useAuth()
  const queryClient = useQueryClient()

  const {
    data: user,
    isLoading: userLoading,
    error: userError,
    refetch: refetchUser,
  } = useQuery({
    queryKey: ['me'],
    queryFn: () => api.auth.me(),
  })

  const {
    data: profile,
    isLoading: profileLoading,
    error: profileError,
    refetch: refetchProfile,
  } = useProfile()

  const [editingName, setEditingName] = useState(false)
  const [displayName, setDisplayName] = useState('')

  const updateMe = useMutation({
    mutationFn: (data: { displayName: string }) => api.auth.updateMe(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['me'] })
      setEditingName(false)
    },
    onError: (err) => notify('No se pudo guardar el nombre', apiErrorMessage(String(err))),
  })

  // Every profile change is applied to the cache right away and the requests
  // run one after another (scope), so quick taps build on each other instead
  // of each starting from the last refetch — two allergens tapped quickly
  // used to save only the second.
  const updateProfile = useMutation({
    mutationFn: api.auth.updateProfile,
    scope: { id: 'profile' },
    onSuccess: (_data, vars) => {
      if ('nutritionTargets' in vars) void refreshAfter(queryClient, 'goals')
    },
    onError: (err) => notify('No se pudo guardar el perfil', apiErrorMessage(String(err))),
    onSettled: () => {
      // Re-read the saved profile once the last pending change is done
      // (or right away after a failure, so the screen shows what was kept).
      if (queryClient.isMutating({ predicate: (m) => m.options.scope?.id === 'profile' }) <= 1)
        void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY })
    },
  })

  function saveProfile(build: (current: Profile | undefined) => ProfilePatch) {
    // A refetch already in flight would land after this edit with the old
    // profile and the next tap would build on it: drop it, the edit wins.
    void queryClient.cancelQueries({ queryKey: PROFILE_QUERY_KEY }, { revert: false, silent: true })
    const current = queryClient.getQueryData<Profile>(PROFILE_QUERY_KEY) ?? profile
    const patch = build(current)
    if (current) queryClient.setQueryData<Profile>(PROFILE_QUERY_KEY, { ...current, ...patch })
    updateProfile.mutate(patch)
  }

  function toggleDiet(option: DietaryOption) {
    saveProfile((p) => {
      const current = (p?.dietaryRestrictions ?? []) as DietaryOption[]
      return {
        dietaryRestrictions: current.includes(option)
          ? current.filter((d) => d !== option)
          : [...current, option],
      }
    })
  }

  function toggleAllergen(key: Allergen) {
    saveProfile((p) => {
      const current = (p?.allergens ?? []).filter((a): a is Allergen =>
        (ALLERGENS as readonly string[]).includes(a),
      )
      return {
        allergens: current.includes(key) ? current.filter((a) => a !== key) : [...current, key],
      }
    })
  }

  function updateServings(delta: number) {
    saveProfile((p) => ({
      preferredServings: Math.max(1, Math.min(20, (p?.preferredServings ?? 2) + delta)),
    }))
  }

  function updateTarget(field: DailyTargetField, delta: number) {
    saveProfile((p) => ({ nutritionTargets: withDailyTarget(p?.nutritionTargets, field, delta) }))
  }

  const PER_MEAL_SLOTS = ['Desayuno', 'Almuerzo', 'Merienda', 'Cena'] as const

  function updateMealTarget(slot: string, delta: number) {
    saveProfile((p) => ({ nutritionTargets: withMealCalories(p?.nutritionTargets, slot, delta) }))
  }

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const changePassword = useMutation({
    mutationFn: () => api.auth.changePassword({ currentPassword, newPassword }),
    onSuccess: async ({ token }) => {
      // Other sessions are signed out; this one keeps going with the new token
      await signIn(token)
      setCurrentPassword('')
      setNewPassword('')
      notify('Contraseña cambiada', 'Las otras sesiones abiertas se cerraron.')
    },
  })
  // A backup the user keeps: recipes, menu, pantry and cooking history
  const exportData = useMutation({
    mutationFn: async () => {
      const data = await api.exportData()
      await downloadJson(`recetario-${localIsoDate(new Date())}.json`, data)
    },
    onError: (err) => notify('No se pudo descargar la copia', apiErrorMessage(String(err))),
  })
  const passwordError = passwordChangeError(changePassword.error, newPassword)

  async function handleSignOut() {
    await signOut()
    router.replace('/auth/login')
  }

  if (userLoading || profileLoading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" />
      </View>
    )
  }

  // Without the saved profile the defaults would show, and a tap on a stepper
  // would overwrite the real targets with them.
  if (userError || profileError)
    return (
      <ErrorState
        message="No se pudo cargar tu perfil."
        onRetry={() => {
          void refetchUser()
          void refetchProfile()
        }}
      />
    )

  const dietary = (profile?.dietaryRestrictions ?? []) as DietaryOption[]
  const servings = profile?.preferredServings ?? 2

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      {/* Avatar */}
      <View style={s.avatar}>
        <Text style={s.avatarText}>
          {user?.displayName?.[0]?.toUpperCase() ?? user?.email[0]?.toUpperCase() ?? '?'}
        </Text>
      </View>

      {/* Name */}
      {editingName ? (
        <View style={s.nameRow}>
          <TextInput
            placeholderTextColor={colors.inkSoft}
            style={s.nameInput}
            value={displayName}
            maxLength={100}
            onChangeText={setDisplayName}
            autoFocus
            onSubmitEditing={() => updateMe.mutate({ displayName })}
          />
          <TouchableOpacity onPress={() => updateMe.mutate({ displayName })}>
            <Text style={s.saveText}>Guardar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setEditingName(false)}>
            <Text style={s.cancelText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => {
            setDisplayName(user?.displayName ?? '')
            setEditingName(true)
          }}
        >
          <Text style={s.name}>{user?.displayName ?? 'Agregá tu nombre'}</Text>
          <Text style={s.editHint}>tocá para editar</Text>
        </TouchableOpacity>
      )}
      <Text style={s.email}>{user?.email}</Text>

      {/* Theme */}
      {themeCtx ? (
        <>
          <Text style={s.sectionTitle}>Tema</Text>
          <View style={s.themeRow}>
            {(
              [
                { key: 'system', label: '🌓 Sistema' },
                { key: 'light', label: '☀️ Claro' },
                { key: 'dark', label: '🌙 Oscuro' },
              ] as { key: ThemePreference; label: string }[]
            ).map(({ key, label }) => {
              const active = themeCtx.preference === key
              return (
                <TouchableOpacity
                  key={key}
                  testID={`theme-${key}`}
                  style={[s.themeChip, active && s.themeChipActive]}
                  onPress={() => themeCtx.setPreference(key)}
                >
                  <Text style={[s.themeChipText, active && s.themeChipTextActive]}>{label}</Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </>
      ) : null}

      {/* Preferred servings */}
      <Text style={s.sectionTitle}>Porciones por defecto</Text>
      <View style={s.servingsRow}>
        <TouchableOpacity style={s.servingsBtn} onPress={() => updateServings(-1)}>
          <Text style={s.servingsBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={s.servingsValue}>{servings}</Text>
        <TouchableOpacity style={s.servingsBtn} onPress={() => updateServings(1)}>
          <Text style={s.servingsBtnText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Dietary restrictions */}
      <Text style={s.sectionTitle}>Preferencias dietéticas</Text>
      <View style={s.chips}>
        {DIETARY_OPTIONS.map((opt) => {
          const active = dietary.includes(opt)
          return (
            <TouchableOpacity
              key={opt}
              testID={`profile-diet-chip-${opt}`}
              style={[s.chip, active && s.chipActive]}
              onPress={() => toggleDiet(opt)}
            >
              <Text style={[s.chipText, active && s.chipTextActive]}>{DIETARY_LABELS[opt]}</Text>
            </TouchableOpacity>
          )
        })}
      </View>

      {/* Allergens */}
      <Text style={s.sectionTitle}>Alergias e intolerancias</Text>
      <Text style={s.sectionHint}>Te avisamos en cada receta que los contenga.</Text>
      <View style={s.chips}>
        {ALLERGENS.map((key) => {
          const active = (profile?.allergens ?? []).includes(key)
          return (
            <TouchableOpacity
              key={key}
              testID={`allergen-chip-${key}`}
              style={[s.chip, active && s.chipActive]}
              onPress={() => toggleAllergen(key)}
            >
              <Text style={[s.chipText, active && s.chipTextActive]}>{ALLERGEN_LABELS[key]}</Text>
            </TouchableOpacity>
          )
        })}
      </View>

      {/* Configurator */}
      <TouchableOpacity style={s.row} onPress={() => router.push('/config')}>
        <Text style={s.rowText}>⚙️ Configuración de taxonomía</Text>
        <Text style={s.chevron}>›</Text>
      </TouchableOpacity>

      {/* Stats */}
      <TouchableOpacity style={s.row} onPress={() => router.push('/stats')}>
        <Text style={s.rowText}>📊 Estadísticas</Text>
        <Text style={s.chevron}>›</Text>
      </TouchableOpacity>

      {/* Nutrition targets */}
      <Text style={s.sectionTitle}>Objetivos nutricionales diarios</Text>
      {(
        [
          { field: 'daily_calories' as const, label: 'Calorías', unit: 'kcal', step: 100 },
          { field: 'daily_protein_g' as const, label: 'Proteína', unit: 'g', step: 5 },
          { field: 'daily_carbs_g' as const, label: 'Carbohidratos', unit: 'g', step: 10 },
          { field: 'daily_fat_g' as const, label: 'Grasa', unit: 'g', step: 5 },
        ] as const
      ).map(({ field, label, unit, step }) => {
        const t = profile?.nutritionTargets as Record<string, number> | null
        // Unset targets show the defaults the steppers start from
        const val = t?.[field] ?? DEFAULT_NUTRITION_TARGETS[field]
        return (
          <View key={field} style={s.targetRow}>
            <Text style={s.targetLabel}>{label}</Text>
            <TouchableOpacity
              testID={`target-${field}-minus`}
              style={s.servingsBtn}
              onPress={() => updateTarget(field, -step)}
            >
              <Text style={s.servingsBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={s.targetValue}>
              {val}
              <Text style={s.targetUnit}> {unit}</Text>
            </Text>
            <TouchableOpacity
              testID={`target-${field}-plus`}
              style={s.servingsBtn}
              onPress={() => updateTarget(field, step)}
            >
              <Text style={s.servingsBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        )
      })}

      {/* Per-meal calorie goals */}
      <Text style={s.sectionTitle}>Objetivos por comida (calorías)</Text>
      {PER_MEAL_SLOTS.map((slot) => {
        const perMeal = (
          profile?.nutritionTargets as { per_meal?: Record<string, { calories?: number }> } | null
        )?.per_meal
        const val = perMeal?.[slot]?.calories ?? 0
        return (
          <View key={slot} style={s.targetRow}>
            <Text style={s.targetLabel}>{slot}</Text>
            <TouchableOpacity
              testID={`meal-target-${slot}-minus`}
              style={s.servingsBtn}
              onPress={() => updateMealTarget(slot, -50)}
            >
              <Text style={s.servingsBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={s.targetValue}>
              {val}
              <Text style={s.targetUnit}> kcal</Text>
            </Text>
            <TouchableOpacity
              testID={`meal-target-${slot}-plus`}
              style={s.servingsBtn}
              onPress={() => updateMealTarget(slot, 50)}
            >
              <Text style={s.servingsBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        )
      })}

      {/* Household */}
      <TouchableOpacity style={s.row} onPress={() => router.push('/household')}>
        <Text style={s.rowText}>🏠 Mi hogar</Text>
        <Text style={s.chevron}>›</Text>
      </TouchableOpacity>

      <Text style={s.sectionTitle}>Cambiar contraseña</Text>
      <TextInput
        testID="password-current"
        style={s.passwordInput}
        placeholder="Contraseña actual"
        placeholderTextColor={colors.inkSoft}
        secureTextEntry
        autoComplete="current-password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />
      <TextInput
        testID="password-new"
        style={s.passwordInput}
        placeholder="Nueva contraseña (mínimo 8 caracteres)"
        placeholderTextColor={colors.inkSoft}
        secureTextEntry
        autoComplete="new-password"
        value={newPassword}
        onChangeText={setNewPassword}
      />
      {passwordError ? (
        <Text testID="password-error" style={s.passwordError}>
          {passwordError}
        </Text>
      ) : null}
      <TouchableOpacity
        testID="password-save"
        accessibilityRole="button"
        style={[s.passwordBtn, !canChangePassword(currentPassword, newPassword) && s.disabled]}
        disabled={!canChangePassword(currentPassword, newPassword) || changePassword.isPending}
        onPress={() => changePassword.mutate()}
      >
        <Text style={s.passwordBtnText}>
          {changePassword.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </Text>
      </TouchableOpacity>

      <Text style={s.sectionTitle}>Tus datos</Text>
      <TouchableOpacity
        testID="profile-export"
        accessibilityRole="button"
        style={s.row}
        disabled={exportData.isPending}
        onPress={() => exportData.mutate()}
      >
        <Text style={s.rowText}>
          {exportData.isPending ? 'Preparando copia…' : '⬇️ Descargar una copia de mis recetas'}
        </Text>
      </TouchableOpacity>

      {/* Sign out */}
      <TouchableOpacity
        testID="profile-signout"
        style={s.signOutBtn}
        onPress={async () => {
          const confirmed = await confirmAsync('Cerrar sesión', '¿Estás seguro?')
          if (confirmed) await handleSignOut()
        }}
      >
        <Text style={s.signOutText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface },
    content: { paddingHorizontal: 24, paddingBottom: 40 },
    center: { flex: 1, backgroundColor: c.paper, justifyContent: 'center', alignItems: 'center' },
    avatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: c.terracotta,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center',
      marginTop: 24,
      marginBottom: 8,
    },
    avatarText: { color: c.surface, fontSize: 32, fontWeight: '700' },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 4,
    },
    nameInput: {
      borderBottomWidth: 1,
      borderColor: c.terracotta,
      fontSize: 20,
      fontWeight: '600',
      padding: 4,
      minWidth: 120,
      textAlign: 'center',
      color: c.ink,
    },
    saveText: { color: c.terracotta, fontWeight: '600' },
    cancelText: { color: c.inkSoft },
    name: { fontSize: 22, fontWeight: '700', color: c.ink, textAlign: 'center' },
    editHint: { fontSize: 11, color: c.inkSoft, textAlign: 'center', marginBottom: 2 },
    email: { fontSize: 14, color: c.inkSoft, textAlign: 'center', marginBottom: 28 },
    themeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
    themeChip: {
      flexGrow: 1,
      flexBasis: 0,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: c.sand,
      alignItems: 'center',
    },
    themeChipActive: { backgroundColor: c.terracotta },
    themeChipText: { fontSize: 13, fontWeight: '600', color: c.ink },
    themeChipTextActive: { color: c.terracottaInk },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: c.inkSoft,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 10,
      marginTop: 20,
      fontFamily: fonts.display,
    },
    sectionHint: { fontSize: 12, color: c.inkSoft, marginTop: -6, marginBottom: 8 },
    servingsRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    servingsBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: c.sand,
      justifyContent: 'center',
      alignItems: 'center',
    },
    servingsBtnText: { fontSize: 20, color: c.ink },
    targetRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 },
    targetLabel: { flex: 1, fontSize: 14, color: c.ink },
    targetValue: {
      fontSize: 16,
      fontWeight: '700',
      color: c.ink,
      minWidth: 60,
      textAlign: 'center',
    },
    targetUnit: { fontSize: 12, fontWeight: '400', color: c.inkSoft },
    servingsValue: {
      fontSize: 24,
      fontWeight: '700',
      color: c.ink,
      minWidth: 32,
      textAlign: 'center',
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 20,
      backgroundColor: c.sand,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    chipActive: { backgroundColor: c.terracottaSoft, borderColor: c.terracotta },
    chipText: { fontSize: 13, color: c.inkSoft, fontWeight: '500' },
    chipTextActive: { color: c.terracotta, fontWeight: '600' },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 16,
      borderTopWidth: 1,
      borderColor: c.sand,
      marginTop: 24,
    },
    rowText: { fontSize: 16, color: c.ink },
    chevron: { fontSize: 20, color: c.inkSoft },
    signOutBtn: {
      borderWidth: 1,
      borderColor: c.danger,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 24,
    },
    signOutText: { color: c.danger, fontSize: 16, fontWeight: '600' },
    passwordInput: {
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 8,
      padding: 12,
      fontSize: 15,
      color: c.ink,
      backgroundColor: c.surface,
      marginBottom: 8,
    },
    passwordError: { color: c.danger, fontSize: 13, marginBottom: 8 },
    passwordBtn: {
      backgroundColor: c.terracotta,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
      minHeight: 44,
      justifyContent: 'center',
    },
    passwordBtnText: { color: c.surface, fontSize: 15, fontWeight: '700' },
    disabled: { opacity: 0.5 },
  })
