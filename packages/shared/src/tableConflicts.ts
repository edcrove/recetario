import { z } from 'zod'
import { ingredientHasAllergen, toAllergenKey } from './allergen.js'
import { dietaryStatus } from './dietary.js'

/** Someone's restrictions: the user's own profile or a household diner's. */
export interface Eater {
  /** "vos" for the user; the diner's name otherwise. */
  name: string
  allergens?: readonly string[] | null
  dietaryRestrictions?: readonly string[] | null
}

export const TableConflictSchema = z.object({
  /** Allergen key ("huevo") or diet tag ("vegano"). */
  restriction: z.string(),
  kind: z.enum(['allergen', 'diet']),
  /** Who it is for: "vos" and/or diners' names. */
  who: z.array(z.string()),
})
export type TableConflict = z.infer<typeof TableConflictSchema>

/**
 * The diners of every household the user has joined — a pending invite shares
 * nothing (the same rule the API applies to visibility).
 */
export function joinedHouseholdDiners<D>(
  households: ReadonlyArray<{
    members?: ReadonlyArray<{ userId: string; acceptedAt?: string | null }>
    diners?: readonly D[]
  }>,
  userId: string,
): D[] {
  return households
    .filter((h) => h.members?.some((m) => m.userId === userId && !!m.acceptedAt))
    .flatMap((h) => [...(h.diners ?? [])])
}

/**
 * What a recipe conflicts with for everyone at the table, and for whom: the
 * allergens its ingredients contain and the diets they break. Matching is by
 * ingredient name (see ingredientHasAllergen), so no conflict is not proof of safety.
 */
export function tableConflicts(
  ingredientNames: readonly string[],
  eaters: readonly Eater[],
): TableConflict[] {
  const byKey = new Map<string, TableConflict>()
  const add = (restriction: string, kind: TableConflict['kind'], who: string) => {
    const key = `${kind}:${restriction}`
    const found = byKey.get(key)
    if (found) {
      if (!found.who.includes(who)) found.who.push(who)
    } else byKey.set(key, { restriction, kind, who: [who] })
  }
  const recipe = { ingredients: ingredientNames.map((name) => ({ name })) }
  for (const eater of eaters) {
    for (const raw of eater.allergens ?? []) {
      const allergen = toAllergenKey(raw) ?? raw
      if (ingredientNames.some((n) => ingredientHasAllergen(n, allergen)))
        add(allergen, 'allergen', eater.name)
    }
    for (const diet of eater.dietaryRestrictions ?? []) {
      if (dietaryStatus(recipe, diet) === 'no-cumple') add(diet, 'diet', eater.name)
    }
  }
  return [...byKey.values()]
}
