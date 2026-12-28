import { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../src/api/client'
import { sharedLink, importErrorMessage } from '../src/utils/sharedLink'
import { useThemeColors, fonts, type ThemeColors } from '../src/theme/tokens'

/**
 * Import a recipe from a link: opened by the phone's share sheet (the PWA's
 * share target sends ?url=/?text=) or by hand. The API reads the page's
 * structured data; pages without it are left to the agent or the form.
 */
export default function ImportScreen() {
  const c = useThemeColors()
  const s = makeStyles(c)
  const router = useRouter()
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ url?: string; text?: string; title?: string }>()
  const [link, setLink] = useState(() => sharedLink(params))
  const started = useRef(false)

  const importLink = useMutation({
    mutationFn: (url: string) => api.recipes.importUrl(url),
    onSuccess: (recipe) => {
      void queryClient.invalidateQueries({ queryKey: ['recipes'] })
      router.replace(`/recipe/${recipe.id}?saved=1` as never)
    },
  })

  // Arriving from the share sheet with a link: import right away
  useEffect(() => {
    if (started.current || !link) return
    started.current = true
    importLink.mutate(link)
    // Only on arrival, with the link the share sheet sent
  }, [])

  const failure = importLink.error ? importErrorMessage(importLink.error) : null

  return (
    <View style={s.container}>
      <Text style={s.title}>Importar una receta</Text>
      <Text style={s.help}>
        Pegá el link de una página de recetas, o compartila desde el navegador con Recetario.
      </Text>
      <TextInput
        testID="import-url"
        style={s.input}
        value={link}
        onChangeText={setLink}
        placeholder="https://…"
        placeholderTextColor={c.inkSoft}
        autoCapitalize="none"
        keyboardType="url"
        maxLength={2000}
      />
      <TouchableOpacity
        testID="import-submit"
        accessibilityRole="button"
        style={[s.button, (!link.trim() || importLink.isPending) && s.buttonDisabled]}
        disabled={!link.trim() || importLink.isPending}
        onPress={() => importLink.mutate(link.trim())}
      >
        {importLink.isPending ? (
          <ActivityIndicator color={c.terracottaInk} />
        ) : (
          <Text style={s.buttonText}>Importar</Text>
        )}
      </TouchableOpacity>
      {failure && (
        <View testID="import-error" style={s.errorBox}>
          <Text style={s.errorText}>{failure.message}</Text>
          {failure.noRecipe && (
            <TouchableOpacity
              testID="import-manual"
              accessibilityRole="button"
              style={s.secondary}
              onPress={() => router.replace('/recipe/new' as never)}
            >
              <Text style={s.secondaryText}>Cargarla a mano</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface, padding: 16, gap: 12 },
    title: { fontSize: 24, fontFamily: fonts.display, color: c.ink },
    help: { fontSize: 15, color: c.inkSoft, lineHeight: 21 },
    input: {
      borderWidth: 1,
      borderColor: c.inkSoft,
      borderRadius: 10,
      padding: 12,
      fontSize: 15,
      color: c.ink,
      backgroundColor: c.surface,
    },
    button: {
      minHeight: 48,
      borderRadius: 10,
      backgroundColor: c.terracotta,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: c.terracottaInk, fontWeight: '700', fontSize: 16 },
    errorBox: { backgroundColor: c.warningSoft, borderRadius: 10, padding: 12, gap: 8 },
    errorText: { color: c.warningInk, fontSize: 14, lineHeight: 20 },
    secondary: {
      minHeight: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.inkSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryText: { color: c.ink, fontWeight: '700' },
  })
