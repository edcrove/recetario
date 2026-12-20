import { createRouter } from './router.js'
import { createRoute as defineRoute, z } from '@hono/zod-openapi'
import { recipeRepository } from '../db/repository.js'
import { accountRepository } from '../db/account-repository.js'
import { pantryRepository } from '../db/pantry-repository.js'
import { exportRepository } from '../db/export-repository.js'
import { authMiddleware } from '../middleware/auth.js'
import '../types.js'

export const exportRoute = createRouter()
exportRoute.use('/export', authMiddleware)

/** Bumped when the shape changes, so a future import can tell versions apart. */
export const EXPORT_FORMAT = 'recetario-export/1'
const PAGE = 200

// GET /v1/export — everything the caller owns, as one JSON download (backup)
const route = defineRoute({
  method: 'get',
  path: '/export',
  security: [{ ApiKeyAuth: [] }],
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            format: z.literal(EXPORT_FORMAT),
            exportedAt: z.string(),
            profile: z.unknown(),
            recipes: z.array(z.unknown()),
            pantry: z.array(z.unknown()),
            menu: z.array(z.unknown()),
            cookSessions: z.array(z.unknown()),
          }),
        },
      },
      description:
        'A backup of your own recipes (with ingredients and steps), pantry, menu history, cooking history and profile',
    },
  },
})

exportRoute.openapi(route, async (c) => {
  const ownerId = c.get('ownerId')
  const recipes = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await recipeRepository.list({ ownedBy: ownerId }, { limit: PAGE, offset })
    recipes.push(...page)
    if (page.length < PAGE) break
  }
  const [profile, pantry, menu, cookSessions] = await Promise.all([
    accountRepository.findProfile(ownerId),
    pantryRepository.list(ownerId),
    exportRepository.menuEntries(ownerId),
    exportRepository.cookSessions(ownerId),
  ])
  const day = new Date().toISOString().slice(0, 10)
  c.header('Content-Disposition', `attachment; filename="recetario-${day}.json"`)
  return c.json(
    {
      format: EXPORT_FORMAT,
      exportedAt: new Date().toISOString(),
      profile,
      recipes,
      // Shared households' items belong to their owners' exports
      pantry: pantry.filter((p) => p.ownerId === ownerId),
      menu,
      cookSessions: cookSessions.map((s) => ({ ...s, cookedAt: s.cookedAt.toISOString() })),
    },
    200,
  )
})
