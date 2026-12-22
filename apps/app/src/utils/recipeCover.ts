/**
 * The warm stand-in for a recipe without a photo (Cocina cálida spec: dish-type
 * placeholders instead of empty cards): one emoji and two palette tones per
 * category, so a list still scans by shape and colour.
 */
export interface Cover {
  emoji: string
  /** Index into the cover tones (light and dark themes share the order). */
  tone: 0 | 1 | 2 | 3
}

const BY_CATEGORY: Record<string, Cover> = {
  desayuno: { emoji: '🥐', tone: 2 },
  almuerzo: { emoji: '🍲', tone: 0 },
  cena: { emoji: '🍝', tone: 1 },
  postre: { emoji: '🍰', tone: 3 },
  snack: { emoji: '🥪', tone: 2 },
  bebida: { emoji: '🥤', tone: 3 },
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export function recipeCover(category: string | null | undefined): Cover {
  return BY_CATEGORY[plain(category ?? '')] ?? { emoji: '🍳', tone: 0 }
}

/** The recipe's first photo if it has one usable link, else null. */
export function recipePhoto(images: readonly string[] | null | undefined): string | null {
  const first = images?.[0]
  return first && /^https:\/\//i.test(first) ? first : null
}
