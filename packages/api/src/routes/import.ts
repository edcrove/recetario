import { createRouter } from './router.js'
import { createRoute as defineRoute, z } from '@hono/zod-openapi'
import {
  CreateRecipeSchema,
  RecipeSchema,
  parseRecipeFromHtml,
  parsedToCreateRecipe,
} from '@recetario/shared'
import { recipeRepository } from '../db/repository.js'
import { authMiddleware } from '../middleware/auth.js'
import { rateLimitMiddleware } from '../middleware/rateLimit.js'
import { fetchPageHtml, isSafeImportUrl } from '../import/safe-fetch.js'
import '../types.js'

export const importRoute = createRouter()
importRoute.use('/recipes/import-url', authMiddleware)
importRoute.use('/recipes/import-url', rateLimitMiddleware)

const errorSchema = z.object({ error: z.string(), code: z.string().optional() })

// POST /v1/recipes/import-url — save a recipe from a page's structured data.
// No inference: pages without schema.org/JSON-LD markup are left to the agent.
const route = defineRoute({
  method: 'post',
  path: '/recipes/import-url',
  security: [{ ApiKeyAuth: [] }],
  request: {
    body: {
      content: {
        'application/json': { schema: z.object({ url: z.string().trim().min(1).max(2000) }) },
      },
      required: true,
    },
  },
  responses: {
    201: { content: { 'application/json': { schema: RecipeSchema } }, description: 'Imported' },
    200: {
      content: { 'application/json': { schema: RecipeSchema } },
      description: 'Already saved from that link: returned unchanged',
    },
    400: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'Not a public https link',
    },
    422: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'The page has no recipe in a standard format (code no_structured_recipe)',
    },
    502: {
      content: { 'application/json': { schema: errorSchema } },
      description: 'The page could not be fetched',
    },
  },
})

importRoute.openapi(route, async (c) => {
  const { url } = c.req.valid('json')
  if (!isSafeImportUrl(url))
    return c.json({ error: 'Only public https links can be imported' }, 400)
  // A link already saved opens that recipe as it is: importing again must never
  // overwrite the edits the family made to it (a shared /importar link runs on open)
  const ownerId = c.get('ownerId')
  const savedId = await recipeRepository.findIdBySourceUrl(ownerId, url)
  const saved = savedId ? await recipeRepository.findById(savedId, { ownedBy: ownerId }) : null
  if (saved) return c.json(saved, 200)
  let html: string
  try {
    html = await fetchPageHtml(url)
  } catch (err) {
    return c.json({ error: `Could not fetch the page: ${(err as Error).message}` }, 502)
  }
  const parsed = parseRecipeFromHtml(html)
  const draft = parsed ? parsedToCreateRecipe(parsed, url) : null
  const body = draft ? CreateRecipeSchema.safeParse(draft) : null
  if (!body?.success)
    return c.json(
      {
        error:
          'This page has no recipe in a standard format: ask your agent to import it, or type it in',
        code: 'no_structured_recipe',
      },
      422,
    )
  // Imported recipes carry no diet tags, so there is nothing for them to contradict
  // upsert, not create: it also records the link (recipe_sources), so sharing the
  // same page again finds this recipe above instead of saving a duplicate
  const { recipe } = await recipeRepository.upsert(ownerId, body.data)
  return c.json(recipe, 201)
})
