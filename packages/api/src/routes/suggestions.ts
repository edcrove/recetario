import { createRouter } from './router.js'
import { createRoute as defineRoute, z } from '@hono/zod-openapi'
import {
  resolveCanonical,
  rankSuggestions,
  computeDayNutrition,
  addIsoDays,
  type MacroTotals,
  SuggestionSchema,
  tableConflicts,
  joinedHouseholdDiners,
  type Eater,
} from '@recetario/shared'
import { accountRepository } from '../db/account-repository.js'
import { householdRepository } from '../db/household-repository.js'
import { pantryRepository } from '../db/pantry-repository.js'
import { ingredientRepository } from '../db/ingredient-repository.js'
import { menuRepository } from '../db/menu-repository.js'
import { cookSessionsRepository } from '../db/cook-sessions-repository.js'
import { authMiddleware } from '../middleware/auth.js'
import { userToday } from '../db/user-time.js'
import '../types.js'

export const suggestionsRoute = createRouter()
suggestionsRoute.use('/suggestions/*', authMiddleware)

const bodySchema = z
  .object({
    ingredients: z.array(z.string().trim().min(1)).optional(),
    usePantry: z.boolean().optional(),
    date: z.iso.date().optional(),
  })
  .refine((b) => (b.ingredients && b.ingredients.length > 0) || b.usePantry, {
    message: 'Provide ingredients[] or usePantry: true',
  })

const suggestionSchema = SuggestionSchema

/** Pantry items expiring within this many days count as "use it up". */
const EXPIRY_WINDOW_DAYS = 3
/** Recipes cooked within this many days rank lower, for variety. */
const RECENT_DAYS = 3

// POST /v1/suggestions/from-ingredients
const route = defineRoute({
  method: 'post',
  path: '/suggestions/from-ingredients',
  security: [{ ApiKeyAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: bodySchema } }, required: true },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: z.array(suggestionSchema) } },
      description:
        'Recipes ranked by cookability and goal fit; those that break an allergy or diet of someone at the table come last, with `conflicts` saying what and for whom',
    },
    400: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Neither ingredients nor pantry provided',
    },
  },
})

suggestionsRoute.openapi(route, async (c) => {
  const ownerId = c.get('ownerId')
  const { ingredients, usePantry, date } = c.req.valid('json')
  const maps = await ingredientRepository.loadCanonicalMaps()
  const toKey = (name: string) => resolveCanonical(name, maps.synonyms, maps.canonicals).key

  // What the user has: the ad-hoc list, plus the in-stock pantry when asked.
  const haveNames = [...(ingredients ?? [])]
  if (usePantry) haveNames.push(...(await pantryRepository.listInStockNames(ownerId)))
  const haveKeys = new Set(haveNames.map(toKey))

  // Remaining daily goal for the given date (null when no date or no target).
  let remaining: MacroTotals | null = null
  if (date) {
    const { entries, target } = await menuRepository.getDayNutritionInputs(ownerId, date)
    const day = computeDayNutrition(entries, target)
    if (day.target) {
      remaining = {
        calories: day.target.calories - day.totals.calories,
        protein_g: day.target.protein_g - day.totals.protein_g,
        carbs_g: day.target.carbs_g - day.totals.carbs_g,
        fat_g: day.target.fat_g - day.totals.fat_g,
      }
    }
  }

  // Secondary signals: use up what expires soon, vary what was cooked
  // recently, and prefer what the user rated well.
  // The user's day, not the server's UTC one (from 21:00 in Uruguay UTC is already tomorrow)
  const today = date ?? (await userToday(ownerId))
  const expiringKeys = new Set(
    (await pantryRepository.listExpiringNames(ownerId, addIsoDays(today, EXPIRY_WINDOW_DAYS))).map(
      toKey,
    ),
  )
  const signals = await cookSessionsRepository.recipeSignals(
    ownerId,
    new Date(`${addIsoDays(today, -RECENT_DAYS)}T00:00:00Z`),
  )

  const recipes = await pantryRepository.listHouseholdRecipesWithIngredients(ownerId)
  const ranked = rankSuggestions(
    recipes.map((r) => ({
      id: r.id,
      title: r.title,
      ingredients: r.ingredients.map((name) => ({ name, key: toKey(name) })),
      nutrition: r.nutrition,
      avgRating: signals.get(r.id)?.avgRating ?? null,
      recentlyCooked: signals.get(r.id)?.recentlyCooked ?? false,
    })),
    haveKeys,
    remaining,
    { expiringKeys },
  )

  // Everyone at the table: the caller and the diners of the households they joined.
  const [profile, households] = await Promise.all([
    accountRepository.findProfile(ownerId),
    householdRepository.listForUser(ownerId),
  ])
  const eaters: Eater[] = [
    { name: 'vos', ...(profile ?? {}) },
    ...joinedHouseholdDiners(households, ownerId),
  ]
  const ingredientsById = new Map(recipes.map((r) => [r.id, r.ingredients]))
  const withConflicts = ranked.map((r) => ({
    ...r,
    conflicts: tableConflicts(ingredientsById.get(r.id) ?? [], eaters),
  }))
  // A dish someone at the table can't eat goes last, keeping the ranking otherwise
  const safe = withConflicts.filter((r) => r.conflicts.length === 0)
  const unsafe = withConflicts.filter((r) => r.conflicts.length > 0)
  return c.json([...safe, ...unsafe], 200)
})
