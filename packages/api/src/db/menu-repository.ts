import { eq, and, gte, lte, inArray, ne, desc } from 'drizzle-orm'
import type {
  MenuEntry,
  CreateMenuEntry,
  MenuSlot,
  MenuEntryStatus,
  ScaledIngredient,
  Unit,
  Nutrition,
  DayNutritionEntry,
  NutritionTargets,
} from '@recetario/shared'
import { addIsoDays } from '@recetario/shared'
import { getDb, schema } from './index.js'
import { getVisibleOwnerIds, UUID_RE } from './household-visibility.js'

type MenuRow = typeof schema.menuEntries.$inferSelect

/** Shown instead of the title of a planned recipe the caller can't open. */
export const HIDDEN_RECIPE_TITLE = 'Receta de otro hogar'

/**
 * `visibleTitle` is the live title of the planned recipe when the caller can
 * see it. An entry whose recipe was deleted keeps the title snapshot taken when
 * it was planned; one pointing at a recipe the caller can't see never shows its
 * title — not even the snapshot (a member of two households could plan one
 * household's private recipe into the other's week).
 */
function mapToMenuEntry(row: MenuRow, visibleTitle?: string): MenuEntry {
  return {
    id: row.id,
    ownerId: row.ownerId,
    date: row.date,
    slot: row.slot as MenuSlot,
    recipeId: row.recipeId,
    servings: row.servings,
    recipeName:
      row.recipeId === null
        ? /* v8 ignore next -- a null snapshot only exists on rows predating the column */
          (row.recipeTitle ?? undefined)
        : (visibleTitle ?? HIDDEN_RECIPE_TITLE),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export class MenuRepository {
  private get db() {
    return getDb()
  }

  /** null when the recipe doesn't exist or the caller can't see it (route → 404). */
  async upsert(ownerId: string, data: CreateMenuEntry): Promise<MenuEntry | null> {
    const db = this.db

    // Only a recipe the user can actually see (own OR household) can be planned —
    // the same visibility as reads. A recipe from another household used to be
    // accepted: its title then showed in this household's week while its
    // ingredients silently dropped from the shopping list (Auditar 2026-10-03),
    // and 200-vs-400 told the caller whether a private id existed.
    const visibleOwners = await getVisibleOwnerIds(ownerId)
    const [recipe] = await db
      .select({ title: schema.recipes.title })
      .from(schema.recipes)
      .where(
        and(eq(schema.recipes.id, data.recipeId), inArray(schema.recipes.ownerId, visibleOwners)),
      )
      .limit(1)
    if (!recipe) return null

    const servings = data.servings ?? (await this.defaultServings(ownerId))
    const [row] = await db
      .insert(schema.menuEntries)
      .values({
        ownerId,
        date: data.date,
        slot: data.slot,
        recipeId: data.recipeId,
        recipeTitle: recipe.title,
        servings,
      })
      .onConflictDoUpdate({
        target: [
          schema.menuEntries.ownerId,
          schema.menuEntries.date,
          schema.menuEntries.slot,
          schema.menuEntries.recipeId,
        ],
        set: { servings, updatedAt: new Date() },
      })
      .returning()

    // upsert always returns a row; defensive guard for the driver contract
    /* v8 ignore next -- @preserve */
    if (!row) throw new Error('Failed to upsert menu entry')

    return mapToMenuEntry(row, recipe.title)
  }

  /**
   * Portions for a dish planned without them (e.g. by an agent): the user's
   * "Porciones por defecto", 2 like the app when unset; 1 for legacy API-key
   * owners, who can't have a profile.
   */
  private async defaultServings(ownerId: string): Promise<number> {
    if (!UUID_RE.test(ownerId)) return 1
    const [profile] = await this.db
      .select({ preferredServings: schema.userProfiles.preferredServings })
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.userId, ownerId))
      .limit(1)
    return profile?.preferredServings ?? 2
  }

  async remove(ownerId: string, date: string, slot: MenuSlot, recipeId?: string): Promise<boolean> {
    const db = this.db
    const conditions = [
      eq(schema.menuEntries.ownerId, ownerId),
      eq(schema.menuEntries.date, date),
      eq(schema.menuEntries.slot, slot),
      // every caller passes a recipeId; the ternary keeps the helper general
      /* v8 ignore next -- @preserve */ ...(recipeId
        ? [eq(schema.menuEntries.recipeId, recipeId)]
        : []),
    ]
    const result = await db
      .delete(schema.menuEntries)
      .where(and(...conditions))
      .returning({ id: schema.menuEntries.id })

    return result.length > 0
  }

  // the whole method; covered by integration tests
  /* v8 ignore next -- @preserve */
  async updateEntry(
    ownerId: string,
    date: string,
    slot: MenuSlot,
    recipeId: string,
    changes: { servings?: number; status?: MenuEntryStatus },
  ): Promise<MenuEntry | null> {
    const db = this.db
    const [row] = await db
      .update(schema.menuEntries)
      .set({ ...changes, updatedAt: new Date() })
      .where(
        and(
          eq(schema.menuEntries.ownerId, ownerId),
          eq(schema.menuEntries.date, date),
          eq(schema.menuEntries.slot, slot),
          eq(schema.menuEntries.recipeId, recipeId),
        ),
      )
      .returning()

    if (!row) return null

    // Same visibility scoping as upsert — never re-resolve (and thus leak) the
    // title of a recipe the caller can't see (e.g. an entry pointing at someone
    // else's private recipe id).
    const visibleOwners = await getVisibleOwnerIds(ownerId)
    const [recipe] = await db
      .select({ title: schema.recipes.title })
      .from(schema.recipes)
      .where(and(eq(schema.recipes.id, recipeId), inArray(schema.recipes.ownerId, visibleOwners)))
      .limit(1)

    return mapToMenuEntry(row, recipe?.title)
  }

  async getWeek(ownerId: string, weekStart: string): Promise<MenuEntry[]> {
    const db = this.db
    const weekEndDate = addIsoDays(weekStart, 6)

    // Household-shared read: the week view shows every housemate's entries.
    // Writes (upsert/remove/updateServings) stay strictly owner-scoped.
    const visibleOwners = await getVisibleOwnerIds(ownerId)

    const rows = await db
      .select()
      .from(schema.menuEntries)
      .where(
        and(
          inArray(schema.menuEntries.ownerId, visibleOwners),
          gte(schema.menuEntries.date, weekStart),
          lte(schema.menuEntries.date, weekEndDate),
        ),
      )

    if (rows.length === 0) return []

    const recipeIds = [...new Set(rows.map((r) => r.recipeId).filter((id) => id !== null))]
    const recipes =
      recipeIds.length > 0
        ? await db
            .select({ id: schema.recipes.id, title: schema.recipes.title })
            .from(schema.recipes)
            // Scope to visible owners: an entry may carry a recipeId the caller
            // can't see (e.g. a planted private id) — never resolve its title.
            .where(
              and(
                inArray(schema.recipes.id, recipeIds),
                inArray(schema.recipes.ownerId, visibleOwners),
              ),
            )
        : []

    const recipeMap = new Map(recipes.map((r) => [r.id, r.title]))

    return rows.map((row) => {
      return mapToMenuEntry(row, row.recipeId ? recipeMap.get(row.recipeId) : undefined)
    })
  }

  async getScaledIngredients(ownerId: string, weekStart: string): Promise<ScaledIngredient[]> {
    const db = this.db
    const weekEndDate = addIsoDays(weekStart, 6)

    // Same household-shared rule as getWeek: the shopping list aggregates the
    // whole household's planned week, not just the caller's entries.
    const visibleOwners = await getVisibleOwnerIds(ownerId)

    const entries = await db
      .select({
        recipeId: schema.menuEntries.recipeId,
        entryServings: schema.menuEntries.servings,
        recipeServings: schema.recipes.servings,
      })
      .from(schema.menuEntries)
      .innerJoin(schema.recipes, eq(schema.menuEntries.recipeId, schema.recipes.id))
      .where(
        and(
          inArray(schema.menuEntries.ownerId, visibleOwners),
          // Only aggregate recipes the caller can see — a planted foreign id must
          // not leak the victim's ingredients/quantities through the shopping list.
          inArray(schema.recipes.ownerId, visibleOwners),
          gte(schema.menuEntries.date, weekStart),
          lte(schema.menuEntries.date, weekEndDate),
        ),
      )

    if (entries.length === 0) return []

    // The inner join above already excludes rows whose recipeId was set to
    // null (recipe deleted), so this filter is purely to satisfy the type
    // checker — every remaining entry.recipeId is guaranteed non-null here.
    const recipeIds = [...new Set(entries.map((e) => e.recipeId).filter((id) => id !== null))]
    const ingredientRows = await db
      .select()
      .from(schema.ingredients)
      .where(inArray(schema.ingredients.recipeId, recipeIds))

    const scaled: ScaledIngredient[] = []
    for (const entry of entries) {
      const scale = entry.entryServings / entry.recipeServings
      const recipeIngredients = ingredientRows.filter((i) => i.recipeId === entry.recipeId)
      for (const ing of recipeIngredients) {
        const qty = ing.quantity !== null ? Number(ing.quantity) * scale : null
        scaled.push({
          name: ing.name,
          quantity: qty !== null ? Math.round(qty * 1000) / 1000 : null,
          unit: (ing.unit as Unit | null) ?? null,
        })
      }
    }

    return scaled
  }

  /**
   * Checked shopping-list item keys for a week, merged across the household
   * (same visibility rule as the week view). Each member's rows are keyed by
   * (owner, week, itemKey); the most recently updated row for a given itemKey
   * wins, so the latest check/uncheck by anyone in the household is what shows.
   */
  async getShoppingChecks(ownerId: string, weekStart: string): Promise<Set<string>> {
    const db = this.db
    const visibleOwners = await getVisibleOwnerIds(ownerId)
    const rows = await db
      .select({
        itemKey: schema.shoppingListChecks.itemKey,
        checked: schema.shoppingListChecks.checked,
        updatedAt: schema.shoppingListChecks.updatedAt,
      })
      .from(schema.shoppingListChecks)
      .where(
        and(
          inArray(schema.shoppingListChecks.ownerId, visibleOwners),
          eq(schema.shoppingListChecks.weekStart, weekStart),
        ),
      )
      // Newest first: the last housemate to tick or untick an item wins
      .orderBy(desc(schema.shoppingListChecks.updatedAt))

    const latest = new Map<string, { checked: boolean }>()
    for (const row of rows) {
      if (!latest.has(row.itemKey)) latest.set(row.itemKey, { checked: row.checked })
    }

    const checkedKeys = new Set<string>()
    for (const [key, value] of latest) {
      if (value.checked) checkedKeys.add(key)
    }
    return checkedKeys
  }

  /** Upserts the caller's check state for one shopping-list item in a week. */
  async setShoppingCheck(
    ownerId: string,
    weekStart: string,
    itemKey: string,
    checked: boolean,
  ): Promise<void> {
    await this.db
      .insert(schema.shoppingListChecks)
      .values({ ownerId, weekStart, itemKey, checked, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [
          schema.shoppingListChecks.ownerId,
          schema.shoppingListChecks.weekStart,
          schema.shoppingListChecks.itemKey,
        ],
        set: { checked, updatedAt: new Date() },
      })
  }

  /**
   * Everything the pure computeDayNutrition() needs for one day: each entry's
   * recipe per-serving nutrition and slot (household-shared,
   * same rule as the week view), plus the caller's daily nutrition target.
   * Kept in one method so the route never touches getDb directly.
   */
  async getDayNutritionInputs(
    ownerId: string,
    date: string,
  ): Promise<{ entries: DayNutritionEntry[]; target: NutritionTargets | null }> {
    const { entries, target } = await this.getNutritionInputs(ownerId, date, date)
    return { entries: entries.map(({ date: _date, ...e }) => e), target }
  }

  /**
   * Nutrition inputs for an inclusive date range. Household-shared like the
   * week view and the day rollup, so /menu/nutrition and /menu/day-nutrition
   * always agree on what was planned.
   */
  async getNutritionInputs(
    ownerId: string,
    from: string,
    to: string,
  ): Promise<{
    entries: (DayNutritionEntry & { date: string })[]
    target: NutritionTargets | null
  }> {
    const db = this.db
    const visibleOwners = await getVisibleOwnerIds(ownerId)

    const rows = await db
      .select({
        date: schema.menuEntries.date,
        slot: schema.menuEntries.slot,
        nutrition: schema.recipes.nutrition,
      })
      .from(schema.menuEntries)
      .innerJoin(schema.recipes, eq(schema.menuEntries.recipeId, schema.recipes.id))
      .where(
        and(
          inArray(schema.menuEntries.ownerId, visibleOwners),
          // A planted foreign recipe id must not leak the victim's nutrition.
          inArray(schema.recipes.ownerId, visibleOwners),
          gte(schema.menuEntries.date, from),
          lte(schema.menuEntries.date, to),
          // A skipped meal wasn't eaten: it doesn't count toward intake.
          ne(schema.menuEntries.status, 'skipped'),
        ),
      )

    const entries = rows.map((r) => ({
      date: r.date,
      mealCategory: r.slot,
      nutrition: (r.nutrition as Nutrition | null) ?? null,
    }))

    // user_profiles.user_id is a uuid FK to users; API-key/legacy owners (non-uuid)
    // can't have a profile, and comparing a non-uuid against a uuid column would
    // make Postgres throw — short-circuit to no target.
    if (!UUID_RE.test(ownerId)) return { entries, target: null }

    const [profile] = await db
      .select({ nutritionTargets: schema.userProfiles.nutritionTargets })
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.userId, ownerId))
      .limit(1)
    // The PATCH /auth/profile route validates against NutritionTargetsSchema
    // before storing, so a cast is safe here (same pattern as the weekly route).
    const target = (profile?.nutritionTargets as NutritionTargets | null) ?? null

    return { entries, target }
  }
}

export const menuRepository = new MenuRepository()
