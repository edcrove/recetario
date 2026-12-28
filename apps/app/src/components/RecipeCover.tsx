import { useState } from 'react'
import { View, Text, Image, StyleSheet } from 'react-native'
import { recipeCover, recipePhoto } from '../utils/recipeCover'
import { useThemeColors } from '../theme/tokens'

interface Props {
  recipe: { category?: string | null; images?: readonly string[] | null; title: string }
  /** 'thumb' for list cards, 'hero' for the top of a recipe. */
  variant: 'thumb' | 'hero'
}

/**
 * The recipe's photo, or a warm dish-type stand-in when it has none or the
 * link fails, so lists scan by picture like every other recipe app.
 */
export function RecipeCover({ recipe, variant }: Props) {
  const c = useThemeColors()
  const [failed, setFailed] = useState(false)
  const photo = failed ? null : recipePhoto(recipe.images)
  const box = variant === 'hero' ? s.hero : s.thumb

  if (photo)
    return (
      <Image
        testID={`recipe-cover-photo-${variant}`}
        source={{ uri: photo }}
        style={[box, { backgroundColor: c.sand }]}
        resizeMode="cover"
        accessibilityLabel={`Foto de ${recipe.title}`}
        onError={() => setFailed(true)}
      />
    )

  const cover = recipeCover(recipe.category)
  const tones = [c.terracottaSoft, c.sageSoft, c.sand, c.warningSoft]
  return (
    <View
      testID={`recipe-cover-placeholder-${variant}`}
      accessible={false}
      style={[box, s.center, { backgroundColor: tones[cover.tone] }]}
    >
      <Text style={variant === 'hero' ? s.heroEmoji : s.thumbEmoji}>{cover.emoji}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  thumb: { width: 64, height: 64, borderRadius: 12 },
  hero: { width: '100%', height: 180, borderRadius: 14, marginBottom: 12 },
  center: { alignItems: 'center', justifyContent: 'center' },
  thumbEmoji: { fontSize: 28 },
  heroEmoji: { fontSize: 56 },
})
