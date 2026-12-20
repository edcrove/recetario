import { useRouter } from 'expo-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CreateRecipe } from '@recetario/shared'
import { Text, TouchableOpacity } from 'react-native'
import { api } from '../../src/api/client'
import { useThemeColors } from '../../src/theme/tokens'
import { RecipeForm, EMPTY_FORM } from '../../src/components/RecipeForm'

export default function NewRecipeScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const colors = useThemeColors()

  const mutation = useMutation({
    mutationFn: (data: CreateRecipe) => api.recipes.create(data),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['recipes'] })
      // replace, not back(): opened directly (reload, link, PWA) there is no
      // history, and the form would sit there inviting a duplicate save.
      router.replace(`/recipe/${created.id}?saved=1`)
    },
  })

  return (
    <RecipeForm
      header={
        <TouchableOpacity
          testID="new-recipe-import"
          accessibilityRole="link"
          style={{ minHeight: 44, justifyContent: 'center' }}
          onPress={() => router.push('/importar' as never)}
        >
          <Text style={{ color: colors.terracotta, fontWeight: '700' }}>
            ¿La tenés en una página? Importala con el link ›
          </Text>
        </TouchableOpacity>
      }
      initial={EMPTY_FORM}
      submitLabel="Guardar Receta"
      isPending={mutation.isPending}
      submitError={mutation.error?.message}
      onSubmit={(payload) => mutation.mutate(payload)}
    />
  )
}
