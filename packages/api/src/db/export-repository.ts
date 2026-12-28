import { asc, eq } from 'drizzle-orm'
import { getDb, schema } from './index.js'

/** Raw rows a user owns that the export adds next to the hydrated recipes. */
export const exportRepository = {
  async menuEntries(ownerId: string) {
    return getDb()
      .select({
        date: schema.menuEntries.date,
        slot: schema.menuEntries.slot,
        recipeId: schema.menuEntries.recipeId,
        recipeTitle: schema.menuEntries.recipeTitle,
        servings: schema.menuEntries.servings,
        status: schema.menuEntries.status,
      })
      .from(schema.menuEntries)
      .where(eq(schema.menuEntries.ownerId, ownerId))
      .orderBy(asc(schema.menuEntries.date))
  },

  async cookSessions(ownerId: string) {
    return getDb()
      .select({
        recipeId: schema.cookSessions.recipeId,
        recipeTitle: schema.cookSessions.recipeTitle,
        cookedAt: schema.cookSessions.cookedAt,
        rating: schema.cookSessions.rating,
        notes: schema.cookSessions.notes,
        servings: schema.cookSessions.servings,
      })
      .from(schema.cookSessions)
      .where(eq(schema.cookSessions.ownerId, ownerId))
      .orderBy(asc(schema.cookSessions.cookedAt))
  },
}
