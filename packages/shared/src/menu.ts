import { z } from 'zod'
import { MAX_SERVINGS } from './schema.js'

export const MenuSlotSchema = z.enum(['Desayuno', 'Almuerzo', 'Merienda', 'Cena', 'Snacks/Otros'])
export type MenuSlot = z.infer<typeof MenuSlotSchema>

/**
 * What happened to a planned dish: still planned, cooked, or skipped (not
 * eaten). Skipped entries stay as history instead of being deleted, and are
 * left out of the day's intake.
 */
export const MenuEntryStatusSchema = z.enum(['planned', 'cooked', 'skipped'])
export type MenuEntryStatus = z.infer<typeof MenuEntryStatusSchema>

export const MenuEntrySchema = z.object({
  id: z.uuid(),
  ownerId: z.string(),
  date: z.iso.date(), // YYYY-MM-DD
  slot: MenuSlotSchema,
  // Nullable: deleting a recipe sets this to null instead of destroying the
  // menu entry (see 2026-07-03 audit finding). recipeName still resolves via
  // the recipeTitle snapshot taken when the entry was created.
  recipeId: z.uuid().nullable(),
  servings: z.number().int().positive().max(MAX_SERVINGS),
  recipeName: z.string().optional(),
  status: MenuEntryStatusSchema.default('planned'),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type MenuEntry = z.infer<typeof MenuEntrySchema>

export const CreateMenuEntrySchema = z.object({
  date: z.iso.date(),
  slot: MenuSlotSchema,
  recipeId: z.uuid(),
  // Omitted: the planner's default portions (see MenuRepository.upsert)
  servings: z.number().int().positive().max(MAX_SERVINGS).optional(),
})
export type CreateMenuEntry = z.infer<typeof CreateMenuEntrySchema>

export const MenuWeekSchema = z.object({
  weekStart: z.iso.date(),
  entries: z.array(MenuEntrySchema),
})
export type MenuWeek = z.infer<typeof MenuWeekSchema>

/** Shifts a YYYY-MM-DD date by whole days in UTC (no DST or local-zone drift). */
export function addIsoDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
