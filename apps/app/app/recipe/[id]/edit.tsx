import { View, ActivityIndicator, StyleSheet } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UpdateRecipe } from '@recetario/shared'
import { api } from '../../../src/api/client'
import { ErrorState } from '../../../src/components/ErrorState'
import { loadErrorInfo } from '../../../src/utils/loadError'
import { recipeToFormState } from '../../../src/utils/recipeForm'
import { refreshAfter } from '../../../src/utils/menuCache'
import { RecipeForm } from '../../../src/components/RecipeForm'
import { useThemeColors, type ThemeColors } from '../../../src/theme/tokens'

export default function EditRecipeScreen() {
  const colors = useThemeColors()
  const st = makeStyles(colors)
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()

  const {
    data: recipe,
    error,
    refetch,
  } = useQuery({
    queryKey: ['recipe', id],
    queryFn: () => api.recipes.get(id),
  })

  const mutation = useMutation({
    mutationFn: (data: UpdateRecipe) => api.recipes.update(id, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recipe', id] })
      void refreshAfter(queryClient, 'recipe')
      if (router.canGoBack()) router.back()
      else router.replace(`/recipe/${id}?saved=1`)
    },
  })

  if (!recipe) {
    if (error) {
      const info = loadErrorInfo(error, 'la receta')
      return (
        <ErrorState
          message={info.message}
          onRetry={info.canRetry ? () => void refetch() : undefined}
          onHome={() => router.replace('/')}
        />
      )
    }
    return (
      <View style={st.center}>
        <ActivityIndicator size="large" />
      </View>
    )
  }

  return (
    <RecipeForm
      key={recipe.id}
      initial={recipeToFormState(recipe)}
      submitLabel="Guardar Cambios"
      isPending={mutation.isPending}
      submitError={mutation.error?.message}
      onSubmit={(payload) => mutation.mutate(payload)}
    />
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    center: { flex: 1, backgroundColor: c.paper, justifyContent: 'center', alignItems: 'center' },
    error: { color: c.danger },
  })
