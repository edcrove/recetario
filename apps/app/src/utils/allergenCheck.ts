import type { Recipe } from '@recetario/shared'
import {
  DIETARY_LABELS as SHARED_DIETARY_LABELS,
  dietaryStatus,
  ingredientHasAllergen,
} from '@recetario/shared'

export const DIETARY_LABELS: Record<string, string> = SHARED_DIETARY_LABELS

export interface DietaryProfile {
  allergens?: string[]
  dietaryRestrictions?: string[]
}

export interface AllergenCheckResult {
  matchedAllergens: string[]
  /** Diets an ingredient contradicts. */
  unmetDietary: string[]
  /** Diets the recipe isn't tagged with but nothing contradicts — unknown, not a violation. */
  unverifiedDietary: string[]
}

const EMPTY_RESULT: AllergenCheckResult = {
  matchedAllergens: [],
  unmetDietary: [],
  unverifiedDietary: [],
}

// Pure so it can be reused by both the full AllergenWarning banner and the
// compact AllergenBadge used in list/picker contexts, without duplicating
// the matching logic or each re-fetching the profile independently.
export function checkAllergens(
  recipe: Pick<Recipe, 'ingredients' | 'dietaryTags'>,
  profile: DietaryProfile | undefined,
): AllergenCheckResult {
  if (!profile) return EMPTY_RESULT

  const userAllergens = profile.allergens ?? []
  const userDietary = profile.dietaryRestrictions ?? []

  // Both sides are normalized (case/accents/plurals/presentation) and the
  // allergen expands to its aliases, so "Cacahuate" trips a "maní" allergy.
  const matchedAllergens = userAllergens.filter((allergen) =>
    recipe.ingredients.some((i) => ingredientHasAllergen(i.name, allergen)),
  )

  const status = (d: string) => dietaryStatus(recipe, d)
  const unmetDietary = userDietary.filter((d) => status(d) === 'no-cumple')
  const unverifiedDietary = userDietary.filter((d) => status(d) === 'sin-verificar')

  return { matchedAllergens, unmetDietary, unverifiedDietary }
}

export interface ConflictSummary {
  /** "Huevo (Sofi), Maní" — empty when nothing conflicts. */
  text: string
  /** True when an allergen matched (⚠️); false when only a diet is unmet (🚫). */
  hasAllergen: boolean
  /** Spoken version for screen readers. */
  accessibilityLabel: string
}

/**
 * One-line summary of what a recipe conflicts with and for whom, for compact
 * places (menu chips, picker rows). `forWhom(restriction)` returns the people
 * it is for ("vos" alone is left unsaid).
 */
export function conflictSummary(
  recipe: Pick<Recipe, 'ingredients' | 'dietaryTags'>,
  profile: DietaryProfile | undefined,
  forWhom: (restriction: string) => string[],
  allergenName: (allergen: string) => string,
): ConflictSummary {
  const { matchedAllergens, unmetDietary } = checkAllergens(recipe, profile)
  const who = (r: string) => {
    const people = forWhom(r)
    return people.length > 0 && people.join() !== 'vos' ? ` (${people.join(', ')})` : ''
  }
  const allergens = matchedAllergens.map((a) => `${allergenName(a)}${who(a)}`)
  // Only labelled diets can be unmet (keto/paleo are never auto-checked).
  /* v8 ignore start */
  const dietName = (d: string) => DIETARY_LABELS[d] ?? d
  /* v8 ignore stop */
  const diets = unmetDietary.map((d) => `no apta ${dietName(d)}${who(d)}`)
  const text = [...allergens, ...diets].join(', ')
  const spoken = [
    allergens.length > 0 ? `Contiene ${allergens.join(', ')}` : '',
    diets.length > 0 ? diets.join(', ') : '',
  ]
    .filter(Boolean)
    .join('. ')
  return {
    text,
    hasAllergen: allergens.length > 0,
    accessibilityLabel: spoken ? `Atención: ${spoken}` : '',
  }
}
