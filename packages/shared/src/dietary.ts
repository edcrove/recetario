import type { DietaryTag } from './schema.js'
import { ingredientHasAllergen } from './allergen.js'
import { normalizeIngredientKey } from './ingredientCanonical.js'

/** A stricter diet satisfies the looser ones it implies. */
const IMPLIES: Partial<Record<DietaryTag, DietaryTag[]>> = {
  vegano: ['vegetariano', 'sin-lactosa'],
}

/** The tags plus everything they imply (vegano ⇒ vegetariano, sin-lactosa). */
export function expandDietaryTags(tags: readonly string[]): Set<string> {
  const out = new Set<string>(tags)
  for (const t of tags) for (const implied of IMPLIES[t as DietaryTag] ?? []) out.add(implied)
  return out
}

const norm = (s: string) => normalizeIngredientKey(s)

const MEAT_TERMS = [
  'carne',
  'pollo',
  'gallina',
  'pavo',
  'pato',
  'cerdo',
  'chancho',
  'bondiola',
  'jamon',
  'panceta',
  'tocino',
  'chorizo',
  'salchicha',
  'morcilla',
  'longaniza',
  'salame',
  'mortadela',
  'lomo',
  'matambre',
  'vacio',
  'nalga',
  'peceto',
  'bife',
  'costilla',
  'osobuco',
  'entraña',
  'mondongo',
  'higado',
  'molleja',
  'cordero',
  'chivito',
  'conejo',
  'hamburguesa',
  'pechuga',
  'muslo',
  'pata de pollo',
  'caldo de carne',
  'caldo de pollo',
  'gelatina',
  'cuadril',
  'colita de cuadril',
  'bacon',
  'suprema',
  'achura',
  'chinchulin',
  'riñon',
  'prosciutto',
  'pepperoni',
  'jamon crudo',
  'lengua',
  'carre',
  'milanesa',
  'albondiga',
  'pancetta',
  'guanciale',
].map(norm)

const MEAT_EXCEPT = [
  'carne de soja',
  'carne vegetal',
  'hamburguesa de lenteja',
  'hamburguesa de garbanzo',
  'hamburguesa vegetal',
  'chorizo vegano',
  'chorizo de soja',
  'hamburguesa de soja',
  'hamburguesa de quinoa',
  'hamburguesa vegana',
  'salchicha de soja',
  'salchicha vegana',
  'salchicha vegetal',
  'milanesa de soja',
  'milanesa de berenjena',
  'milanesa de zapallo',
  'milanesa vegana',
  'albondiga de lenteja',
  'albondiga vegana',
  'bacon vegano',
  'lengua de gato',
  'gelatina vegetal',
  'gelatina de agar',
].map(norm)

// "asado" is also a cooking method ("zapallo asado"), which normalization strips,
// so the cut is matched on the accent-free raw name.
const RAW_MEAT = ['tira de asado', 'asado de tira', 'asado banderita', 'asado del medio']

function hasMeat(ingredientName: string): boolean {
  const raw = ` ${ingredientName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')} `
  if (RAW_MEAT.some((t) => raw.includes(` ${t} `))) return true
  let padded = ` ${norm(ingredientName)} `
  for (const phrase of MEAT_EXCEPT) padded = padded.split(` ${phrase} `).join('  ')
  return MEAT_TERMS.some((t) => padded.includes(` ${t} `))
}

const NOT_HONEY = [
  'miel de maple',
  'miel de caña',
  'miel de agave',
  'miel de arroz',
  'miel vegana',
].map(norm)
const hasHoney = (name: string) => {
  let padded = ` ${norm(name)} `
  for (const phrase of NOT_HONEY) padded = padded.split(` ${phrase} `).join('  ')
  return padded.includes(' miel ')
}

// Lactose-free dairy still contains milk (the allergy), but fits a sin-lactosa diet.
const LACTOSE_FREE = ['sin lactosa', 'deslactosada', 'deslactosado', 'cero lactosa'].map(norm)
const isLactoseFree = (name: string) => {
  const padded = ` ${norm(name)} `
  return LACTOSE_FREE.some((q) => padded.includes(` ${q} `))
}

/**
 * Ingredient checks for the diets that can be decided from ingredient names.
 * keto/paleo depend on amounts and are never auto-checked.
 */
const VIOLATES: Partial<Record<DietaryTag, (ingredientName: string) => boolean>> = {
  vegetariano: (n) =>
    hasMeat(n) ||
    ingredientHasAllergen(n, 'pescado') ||
    ingredientHasAllergen(n, 'crustaceos') ||
    ingredientHasAllergen(n, 'moluscos'),
  vegano: (n) =>
    VIOLATES.vegetariano!(n) ||
    ingredientHasAllergen(n, 'leche') ||
    ingredientHasAllergen(n, 'huevo') ||
    hasHoney(n),
  'sin-gluten': (n) => ingredientHasAllergen(n, 'gluten'),
  'sin-lactosa': (n) => ingredientHasAllergen(n, 'leche') && !isLactoseFree(n),
}

export interface DietaryConflict {
  tag: DietaryTag
  ingredient: string
}

/**
 * Tags a recipe claims that its own ingredients contradict (a "vegano" recipe
 * with chorizo). Used to reject inconsistent tags at the API.
 */
export function dietaryConflicts(
  ingredients: ReadonlyArray<{ name: string }>,
  tags: readonly string[],
): DietaryConflict[] {
  const conflicts: DietaryConflict[] = []
  for (const tag of tags) {
    const violates = VIOLATES[tag as DietaryTag]
    if (!violates) continue
    for (const ing of ingredients) {
      if (violates(ing.name)) conflicts.push({ tag: tag as DietaryTag, ingredient: ing.name })
    }
  }
  return conflicts
}

export type DietaryStatus = 'cumple' | 'no-cumple' | 'sin-verificar'

/**
 * Whether a recipe fits a diet: 'no-cumple' when an ingredient contradicts it,
 * 'cumple' when the recipe is tagged with it (directly or by implication), and
 * 'sin-verificar' otherwise — a missing tag is unknown, not a violation.
 */
export function dietaryStatus(
  recipe: { ingredients: ReadonlyArray<{ name: string }>; dietaryTags?: readonly string[] | null },
  diet: string,
): DietaryStatus {
  const violates = VIOLATES[diet as DietaryTag]
  if (violates && recipe.ingredients.some((i) => violates(i.name))) return 'no-cumple'
  return expandDietaryTags(recipe.dietaryTags ?? []).has(diet) ? 'cumple' : 'sin-verificar'
}
