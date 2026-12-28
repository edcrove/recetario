import type { Unit } from './schema.js'
import type { ParsedRecipe } from './recipeImport.js'

const VULGAR: Record<string, number> = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75 }

/** "1/2", "1 1/2", "½", "1½", "0,5", "2-3" (first of a range) → a number. Only called on AMOUNT matches. */
function parseAmount(text: string): number {
  const t = text.replace(',', '.')
  const vulgar = /^(\d+)?\s*([½⅓⅔¼¾])$/.exec(t)
  if (vulgar) return Number(vulgar[1] ?? 0) + VULGAR[vulgar[2]!]!
  const mixed = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(t)
  if (mixed) return Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3])
  // A range counts from its first number; a plain amount has only that one
  return Number(t.split(/[-–]/)[0])
}

/** Spanish (and common English) unit words → the app's units. */
const UNIT_WORDS: Array<[RegExp, Unit]> = [
  [/^(?:kg|kgs|kilo|kilos|kilogramos?)$/i, 'kg'],
  [/^(?:g|gr|grs|gramos?)$/i, 'g'],
  [/^(?:ml|cc|mililitros?)$/i, 'ml'],
  [/^(?:l|lt|lts|litros?)$/i, 'l'],
  [/^(?:tazas?|cups?)$/i, 'cup'],
  [/^(?:cdas?|cucharadas?|tbsp)$/i, 'tbsp'],
  [/^(?:cditas?|cdtas?|cucharaditas?|tsp)$/i, 'tsp'],
  [/^(?:pizcas?|pinch)$/i, 'pinch'],
  [/^(?:rodajas?|fetas?|rebanadas?|slices?)$/i, 'slice'],
  [/^(?:dientes?)$/i, 'clove'],
  [/^(?:unidad(?:es)?|u)$/i, 'unit'],
]

// Each digit can match in only one way, so a long run of digits stays linear
const AMOUNT =
  /^((?:\d+\s+)?\d+\/\d+|(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*[-–]\s*(?:\d+(?:[.,]\d+)?|[.,]\d+)|\s*[½⅓⅔¼¾])?|[½⅓⅔¼¾])\s*/

export interface IngredientParts {
  name: string
  quantity: number | null
  unit: Unit | null
}

/**
 * A recipe page's ingredient line, read deterministically (no inference):
 * "200 g de harina" → 200 g harina; "2 dientes de ajo" → 2 clove ajo;
 * "sal a gusto" → name only. Anything unclear stays in the name, untouched.
 */
export function parseIngredientLine(line: string): IngredientParts {
  const text = line.replace(/\s+/g, ' ').trim()
  const amount = AMOUNT.exec(text)
  if (!amount) return { name: text, quantity: null, unit: null }
  const quantity = parseAmount(amount[1]!.trim())
  let rest = text.slice(amount[0].length)
  let unit: Unit | null = null
  const word = /^([a-záéíóúñ.]+)\.?\s+/i.exec(rest)
  const match = word ? UNIT_WORDS.find(([re]) => re.test(word[1]!.replace(/\.$/, ''))) : undefined
  if (word && match) {
    unit = match[1]
    rest = rest.slice(word[0].length)
  }
  rest = rest.replace(/^de(?:\s+|$)/i, '').trim()
  if (!rest) return { name: text, quantity: null, unit: null }
  return { name: rest, quantity, unit: unit ?? 'unit' }
}

/** A page's structured recipe → the app's create payload (null when it has no usable recipe). */
export function parsedToCreateRecipe(parsed: ParsedRecipe, sourceUrl: string) {
  const ingredients = parsed.ingredients
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseIngredientLine)
  if (!parsed.title?.trim() || ingredients.length === 0) return null
  const minutes = (n: number | undefined) =>
    n !== undefined && Number.isInteger(n) && n > 0 && n <= 10_080 ? n : undefined
  return {
    title: parsed.title.trim().slice(0, 200),
    servings:
      parsed.servings && parsed.servings > 0 && parsed.servings <= 500
        ? Math.round(parsed.servings)
        : 4,
    category: 'Otro',
    ingredients,
    steps: parsed.steps
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({ text })),
    prepTimeMin: minutes(parsed.prepTimeMin),
    cookTimeMin: minutes(parsed.cookTimeMin),
    totalTimeMin: minutes(parsed.totalTimeMin),
    images: parsed.imageUrl && /^https:\/\//i.test(parsed.imageUrl) ? [parsed.imageUrl] : [],
    source: { type: 'url' as const, url: sourceUrl },
  }
}
