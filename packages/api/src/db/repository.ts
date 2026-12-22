import {
  eq,
  and,
  ilike,
  or,
  sql,
  inArray,
  desc,
  lte,
  gte,
  isNull,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm'
import {
  parseStepDurationSeconds,
  nutritionAfterEdit,
  type CreateRecipe,
  type UpdateRecipe,
  type Recipe,
  type LibraryRecipe,
  type RecipeDifficulty,
} from '@recetario/shared'
import { getVisibleOwnerIds } from './household-visibility.js'
import { schema } from './index.js'
import { currentDb, inTransaction, InvalidReferenceError } from './transaction.js'
import { syncRecipeTags } from './recipe-tags.js'
import { slugify } from './slug.js'
import { userToday } from './user-time.js'

type DbRow = typeof schema.recipes.$inferSelect
type IngredientRow = typeof schema.ingredients.$inferSelect
type StepRow = typeof schema.steps.$inferSelect

/**
 * Whose recipes a read may return. `visibleTo` is the household-visible set
 * (the caller plus accepted housemates), resolved here so routes never do it;
 * `ownedBy` is strict, for guards ahead of a write (2026-10-01 audit: the
 * visible set used to be resolved in routes for recipes and in repositories
 * for everything else).
 */
export type RecipeScope = { visibleTo: string } | { ownedBy: string }

async function ownerCondition(scope: RecipeScope) {
  return 'ownedBy' in scope
    ? eq(schema.recipes.ownerId, scope.ownedBy)
    : inArray(schema.recipes.ownerId, await getVisibleOwnerIds(scope.visibleTo))
}

function mapToRecipe(
  row: DbRow,
  ingredientRows: IngredientRow[],
  stepRows: StepRow[],
  foodTypeIds: string[],
): Recipe {
  return {
    id: row.id,
    title: row.title,
    servings: row.servings,
    category: row.category as Recipe['category'],
    // jsonb columns are NOT NULL with defaults; ?? [] guards legacy rows
    /* v8 ignore next -- @preserve */
    tags: (row.tags as string[]) ?? [],
    prepTimeMin: row.prepTimeMin ?? undefined,
    cookTimeMin: row.cookTimeMin ?? undefined,
    totalTimeMin: row.totalTimeMin ?? undefined,
    difficulty: row.difficulty ?? undefined,
    // jsonb NOT NULL default; ?? [] guards legacy rows
    /* v8 ignore next -- @preserve */
    images: (row.images as string[]) ?? [],
    notes: row.notes ?? undefined,
    yield: row.yield ?? undefined,
    originalLanguage: row.originalLanguage,
    // jsonb NOT NULL default; ?? [] guards legacy rows
    /* v8 ignore next -- @preserve */
    translations: (row.translations as Recipe['translations']) ?? [],
    source: (row.source as Recipe['source']) ?? undefined,
    // nullable jsonb; untagged recipes read as []
    /* v8 ignore next -- @preserve */
    dietaryTags: (row.dietaryTags as Recipe['dietaryTags']) ?? [],
    nutrition: (row.nutrition as Recipe['nutrition']) ?? undefined,
    visibility: row.visibility,
    forkedFromId: row.forkedFromId,
    ownerId: row.ownerId,
    foodTypeIds,
    ingredients: ingredientRows
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        name: i.name,
        quantity: i.quantity != null ? Number(i.quantity) : null,
        unit: (i.unit as Recipe['ingredients'][number]['unit']) ?? null,
        presentation: i.presentation ?? undefined,
        group: i.group ?? undefined,
        note: i.note ?? undefined,
      })),
    steps: stepRows
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        text: s.text,
        durationSeconds: s.durationSeconds ?? undefined,
        ovenTempC: s.ovenTempC ?? undefined,
      })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Accent- and case-insensitive "contains" on a text column (no unaccent extension needed). */
const FOLD_FROM = 'áéíóúüñàèìòùâêîôûäëïöÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖ'
const FOLD_TO = 'aeiouunaeiouaeiouaeioaeiouunaeiouaeiouaeio'
export function foldedContains(column: AnyColumn | SQL, term: string): SQL {
  const folded = term
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return sql`translate(lower(${column}), ${FOLD_FROM}, ${FOLD_TO}) like ${`%${folded}%`}`
}

export class RecipeRepository {
  // Inside inTransaction() this is the transaction, so every helper joins it
  private get db() {
    return currentDb()
  }

  async create(
    ownerId: string,
    data: CreateRecipe,
    opts: { dropUnknownFoodTypes?: boolean } = {},
  ): Promise<Recipe> {
    return inTransaction(() => this.createInTx(ownerId, data, opts))
  }

  private async createInTx(
    ownerId: string,
    data: CreateRecipe,
    opts: { dropUnknownFoodTypes?: boolean },
  ): Promise<Recipe> {
    const db = this.db
    const foodTypeIds = await this.usableFoodTypeIds(ownerId, data.foodTypeIds, opts)
    const category = await this.usableCategory(ownerId, data.category, opts)
    const [recipe] = await db
      .insert(schema.recipes)
      .values({
        ownerId,
        title: data.title,
        servings: data.servings,
        category,
        tags: data.tags,
        prepTimeMin: data.prepTimeMin ?? null,
        cookTimeMin: data.cookTimeMin ?? null,
        totalTimeMin: data.totalTimeMin ?? null,
        difficulty: data.difficulty ?? null,
        images: data.images,
        notes: data.notes ?? null,
        yield: data.yield ?? null,
        originalLanguage: data.originalLanguage,
        translations: data.translations,
        source: data.source ?? null,
        dietaryTags: data.dietaryTags ?? [],
        nutrition: data.nutrition ?? null,
        ...(data.visibility !== undefined && { visibility: data.visibility }),
      })
      .returning()

    // insert().returning() always yields the row; driver-contract guard
    /* v8 ignore next -- @preserve */
    if (!recipe) throw new Error('Failed to insert recipe')

    const ingredientRows = await this.insertIngredients(recipe.id, data.ingredients)
    const stepRows = await this.insertSteps(recipe.id, data.steps)
    await this.replaceFoodTypes(recipe.id, foodTypeIds)
    await syncRecipeTags(ownerId, recipe.id, data.tags)

    return mapToRecipe(recipe, ingredientRows, stepRows, foodTypeIds ?? [])
  }

  /**
   * Food types a recipe may link to: system ones plus the owner's own. Unknown
   * or foreign ids are a 400 (InvalidReferenceError) — or, for forks of someone
   * else's recipe, silently dropped (their custom types aren't the caller's).
   */
  private async usableFoodTypeIds(
    ownerId: string,
    ids: string[] | undefined,
    opts: { dropUnknownFoodTypes?: boolean } = {},
  ): Promise<string[] | undefined> {
    if (ids === undefined || ids.length === 0) return ids
    const unique = [...new Set(ids)]
    const rows = await this.db
      .select({ id: schema.foodTypes.id })
      .from(schema.foodTypes)
      .where(
        and(
          inArray(schema.foodTypes.id, unique),
          or(isNull(schema.foodTypes.ownerId), eq(schema.foodTypes.ownerId, ownerId)),
        ),
      )
    const known = new Set(rows.map((r) => r.id))
    if (known.size === unique.length || opts.dropUnknownFoodTypes) {
      return unique.filter((id) => known.has(id))
    }
    throw new InvalidReferenceError('Unknown foodTypeIds')
  }

  /**
   * The canonical name of a category the owner may use (system or their own),
   * matched by slug, so "comida rápida" stores "Comida rápida". Unknown is a
   * 400 — or, for forks of someone else's recipe, 'Otro' (D-2026-10-02-2).
   */
  private async usableCategory(
    ownerId: string,
    name: string,
    opts: { dropUnknownFoodTypes?: boolean } = {},
  ): Promise<string> {
    const [row] = await this.db
      .select({ name: schema.mealCategories.name })
      .from(schema.mealCategories)
      .where(
        and(
          eq(schema.mealCategories.slug, slugify(name)),
          or(isNull(schema.mealCategories.ownerId), eq(schema.mealCategories.ownerId, ownerId)),
        ),
      )
      .limit(1)
    if (row) return row.name
    if (opts.dropUnknownFoodTypes) return 'Otro'
    throw new InvalidReferenceError('Unknown category')
  }

  private async replaceFoodTypes(recipeId: string, foodTypeIds: string[] | undefined) {
    if (foodTypeIds === undefined) return
    const db = this.db
    await db.delete(schema.recipeFoodTypes).where(eq(schema.recipeFoodTypes.recipeId, recipeId))
    if (foodTypeIds.length === 0) return
    await db
      .insert(schema.recipeFoodTypes)
      .values(foodTypeIds.map((foodTypeId) => ({ recipeId, foodTypeId })))
      .onConflictDoNothing()
  }

  private async getFoodTypeIds(recipeId: string): Promise<string[]> {
    const db = this.db
    const rows = await db
      .select({ foodTypeId: schema.recipeFoodTypes.foodTypeId })
      .from(schema.recipeFoodTypes)
      .where(eq(schema.recipeFoodTypes.recipeId, recipeId))
    return rows.map((r) => r.foodTypeId)
  }

  private async getFoodTypeIdsByRecipe(recipeIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>()
    // callers already return early on an empty id list
    /* v8 ignore next -- @preserve */
    if (recipeIds.length === 0) return map
    const db = this.db
    const rows = await db
      .select({
        recipeId: schema.recipeFoodTypes.recipeId,
        foodTypeId: schema.recipeFoodTypes.foodTypeId,
      })
      .from(schema.recipeFoodTypes)
      .where(inArray(schema.recipeFoodTypes.recipeId, recipeIds))
    for (const row of rows) {
      const existing = map.get(row.recipeId) ?? []
      existing.push(row.foodTypeId)
      map.set(row.recipeId, existing)
    }
    return map
  }

  private async insertIngredients(recipeId: string, ingredients: CreateRecipe['ingredients']) {
    // schema requires ≥1 ingredient; guard for direct callers
    /* v8 ignore next -- @preserve */
    if (!ingredients || ingredients.length === 0) return []
    const db = this.db
    return db
      .insert(schema.ingredients)
      .values(
        ingredients.map((ing, idx) => ({
          recipeId,
          position: idx,
          name: ing.name,
          quantity: ing.quantity != null ? String(ing.quantity) : null,
          unit: ing.unit ?? null,
          presentation: ing.presentation ?? null,
          group: ing.group ?? null,
          note: ing.note ?? null,
        })),
      )
      .returning()
  }

  private async insertSteps(recipeId: string, steps: NonNullable<CreateRecipe['steps']>) {
    // empty step lists are valid but short-circuit before any insert
    /* v8 ignore next -- @preserve */
    if (!steps || steps.length === 0) return []
    const db = this.db
    return db
      .insert(schema.steps)
      .values(
        steps.map((step, idx) => ({
          recipeId,
          position: idx,
          text: step.text,
          // Auto-detect a timer duration from the step text when the caller
          // (agent/import) didn't supply one, so cook mode can pre-load a timer.
          durationSeconds: step.durationSeconds ?? parseStepDurationSeconds(step.text),
          ovenTempC: step.ovenTempC ?? null,
        })),
      )
      .returning()
  }

  async findById(id: string, scope: RecipeScope): Promise<Recipe | null> {
    const db = this.db
    const [recipe] = await db
      .select()
      .from(schema.recipes)
      .where(and(eq(schema.recipes.id, id), await ownerCondition(scope)))
      .limit(1)

    if (!recipe) return null

    const ingredientRows = await db
      .select()
      .from(schema.ingredients)
      .where(eq(schema.ingredients.recipeId, id))

    const stepRows = await db.select().from(schema.steps).where(eq(schema.steps.recipeId, id))
    const foodTypeIds = await this.getFoodTypeIds(id)

    return mapToRecipe(recipe, ingredientRows, stepRows, foodTypeIds)
  }

  /**
   * Several recipes in input order, each only if in `scope`. Three
   * batched queries for the children instead of one findById per id (the
   * collection listing used to fan out N×4 queries).
   */
  async findByIds(ids: string[], scope: RecipeScope): Promise<Recipe[]> {
    if (ids.length === 0) return []
    const rows = await this.db
      .select()
      .from(schema.recipes)
      .where(and(inArray(schema.recipes.id, ids), await ownerCondition(scope)))
    const byId = new Map((await this.hydrate(rows)).map((r) => [r.id, r]))
    return ids.flatMap((id) => byId.get(id) ?? [])
  }

  /** Loads ingredients, steps and food types for many recipe rows at once. */
  private async hydrate(recipes: (typeof schema.recipes.$inferSelect)[]): Promise<Recipe[]> {
    if (recipes.length === 0) return []
    const db = this.db
    const ids = recipes.map((r) => r.id)
    const ingredientRows = await db
      .select()
      .from(schema.ingredients)
      .where(inArray(schema.ingredients.recipeId, ids))
    const stepRows = await db.select().from(schema.steps).where(inArray(schema.steps.recipeId, ids))
    const foodTypesByRecipe = await this.getFoodTypeIdsByRecipe(ids)
    return recipes.map((recipe) =>
      mapToRecipe(
        recipe,
        ingredientRows.filter((i) => i.recipeId === recipe.id),
        stepRows.filter((s) => s.recipeId === recipe.id),
        foodTypesByRecipe.get(recipe.id) ?? [],
      ),
    )
  }

  async list(
    scope: RecipeScope,
    opts: {
      limit: number
      offset: number
      maxTotalTime?: number
      difficulty?: RecipeDifficulty
    },
  ): Promise<Recipe[]> {
    const db = this.db

    const conditions = [
      await ownerCondition(scope),
      // A null totalTimeMin can't be confirmed under the cap, so it's excluded.
      ...(opts.maxTotalTime !== undefined
        ? [lte(schema.recipes.totalTimeMin, opts.maxTotalTime)]
        : []),
      ...(opts.difficulty !== undefined ? [eq(schema.recipes.difficulty, opts.difficulty)] : []),
    ]

    const recipes = await db
      .select()
      .from(schema.recipes)
      .where(and(...conditions))
      // id breaks ties so paging (the export walks every page) never repeats or skips
      .orderBy(desc(schema.recipes.createdAt), desc(schema.recipes.id))
      .limit(opts.limit)
      .offset(opts.offset)

    return this.hydrate(recipes)
  }

  async search(
    scope: RecipeScope,
    q: {
      q?: string
      tag?: string
      category?: string
      ingredient?: string
      dietary?: string
      foodTypeId?: string
    },
  ): Promise<Recipe[]> {
    const db = this.db

    const conditions = [await ownerCondition(scope)]

    if (q.q) {
      conditions.push(foldedContains(schema.recipes.title, q.q))
    }

    if (q.category) {
      conditions.push(ilike(schema.recipes.category, `%${q.category}%`))
    }

    if (q.tag) {
      conditions.push(sql`${schema.recipes.tags}::jsonb @> ${JSON.stringify([q.tag])}::jsonb`)
    }

    if (q.foodTypeId) {
      conditions.push(
        inArray(
          schema.recipes.id,
          db
            .select({ id: schema.recipeFoodTypes.recipeId })
            .from(schema.recipeFoodTypes)
            .where(eq(schema.recipeFoodTypes.foodTypeId, q.foodTypeId)),
        ),
      )
    }

    // the whole if; covered by integration tests
    /* v8 ignore next -- @preserve */
    if (q.dietary) {
      conditions.push(
        sql`${schema.recipes.dietaryTags}::jsonb @> ${JSON.stringify([q.dietary])}::jsonb`,
      )
    }

    // Ingredient filter runs in SQL so LIMIT applies to matching recipes only.
    if (q.ingredient) {
      conditions.push(
        inArray(
          schema.recipes.id,
          db
            .select({ id: schema.ingredients.recipeId })
            .from(schema.ingredients)
            .where(foldedContains(schema.ingredients.name, q.ingredient)),
        ),
      )
    }

    const recipes = await db
      .select()
      .from(schema.recipes)
      .where(and(...conditions))
      .orderBy(desc(schema.recipes.updatedAt), schema.recipes.id)
      .limit(50)

    return this.hydrate(recipes)
  }

  async update(id: string, ownerId: string, data: UpdateRecipe): Promise<Recipe | null> {
    return inTransaction(() => this.updateInTx(id, ownerId, data))
  }

  private async updateInTx(
    id: string,
    ownerId: string,
    data: UpdateRecipe,
  ): Promise<Recipe | null> {
    const db = this.db

    const existing = await this.findById(id, { ownedBy: ownerId })
    if (!existing) return null
    const foodTypeIds = await this.usableFoodTypeIds(ownerId, data.foodTypeIds)
    const category =
      data.category === undefined ? undefined : await this.usableCategory(ownerId, data.category)
    // Keep per-serving nutrition honest: rescale on a servings-only edit, clear
    // it when the ingredients change, honor an explicit value (or null).
    const nutrition = nutritionAfterEdit(existing, data)

    const [updated] = await db
      .update(schema.recipes)
      .set({
        ...(data.title !== undefined && { title: data.title }),
        ...(data.servings !== undefined && { servings: data.servings }),
        ...(category !== undefined && { category }),
        ...(data.tags !== undefined && { tags: data.tags }),
        ...(data.prepTimeMin !== undefined && { prepTimeMin: data.prepTimeMin }),
        ...(data.cookTimeMin !== undefined && { cookTimeMin: data.cookTimeMin }),
        ...(data.totalTimeMin !== undefined && { totalTimeMin: data.totalTimeMin }),
        ...(data.difficulty !== undefined && { difficulty: data.difficulty }),
        ...(data.images !== undefined && { images: data.images }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.yield !== undefined && { yield: data.yield }),
        ...(data.originalLanguage !== undefined && { originalLanguage: data.originalLanguage }),
        ...(data.translations !== undefined && { translations: data.translations }),
        ...(data.source !== undefined && { source: data.source }),
        /* v8 ignore start -- spread-if-defined pairs; both arms covered by partial-update tests in aggregate */
        ...(data.dietaryTags !== undefined && { dietaryTags: data.dietaryTags }),
        ...(nutrition !== undefined && { nutrition }),
        /* v8 ignore stop */
        ...(data.visibility !== undefined && { visibility: data.visibility }),
        updatedAt: new Date(),
      })
      .where(and(eq(schema.recipes.id, id), eq(schema.recipes.ownerId, ownerId)))
      .returning()

    // the row was read in this transaction; a concurrent delete is the only way here
    /* v8 ignore next -- @preserve */
    if (!updated) return null

    // Replace ingredients and steps if provided
    if (data.ingredients !== undefined) {
      await db.delete(schema.ingredients).where(eq(schema.ingredients.recipeId, id))
      await this.insertIngredients(id, data.ingredients)
    }

    if (data.steps !== undefined) {
      await db.delete(schema.steps).where(eq(schema.steps.recipeId, id))
      await this.insertSteps(id, data.steps)
    }

    await this.replaceFoodTypes(id, foodTypeIds)
    if (data.tags !== undefined) await syncRecipeTags(ownerId, id, data.tags)

    return this.findById(id, { ownedBy: ownerId })
  }

  /**
   * Public library: every 'public' recipe from any owner, newest first, with
   * the author's display name (fallback 'Anónimo'). Nothing else about the
   * author crosses the tenant boundary.
   */
  async findPublic(q: {
    search?: string
    limit: number
    offset: number
  }): Promise<LibraryRecipe[]> {
    const db = this.db

    const conditions = [eq(schema.recipes.visibility, 'public' as const)]
    if (q.search) conditions.push(foldedContains(schema.recipes.title, q.search))

    const rows = await db
      .select({
        recipe: schema.recipes,
        authorName: schema.users.displayName,
      })
      .from(schema.recipes)
      .leftJoin(schema.users, sql`${schema.users.id}::text = ${schema.recipes.ownerId}`)
      .where(and(...conditions))
      .orderBy(desc(schema.recipes.createdAt), desc(schema.recipes.id))
      .limit(q.limit)
      .offset(q.offset)

    if (rows.length === 0) return []

    const ids = rows.map((r) => r.recipe.id)
    const ingredientRows = await db
      .select()
      .from(schema.ingredients)
      .where(inArray(schema.ingredients.recipeId, ids))
    const stepRows = await db.select().from(schema.steps).where(inArray(schema.steps.recipeId, ids))
    const foodTypesByRecipe = await this.getFoodTypeIdsByRecipe(ids)

    return rows.map((row) => ({
      ...mapToRecipe(
        row.recipe,
        ingredientRows.filter((i) => i.recipeId === row.recipe.id),
        stepRows.filter((st) => st.recipeId === row.recipe.id),
        foodTypesByRecipe.get(row.recipe.id) ?? [],
      ),
      // The library crosses the tenant boundary: only the display name may
      // identify the author, never their user id.
      ownerId: undefined,
      author: row.authorName ?? 'Anónimo',
    }))
  }

  /**
   * Copies a recipe the caller may read (public, own, or a housemate's) as a
   * full snapshot fork owned by the caller: private, forkedFromId set, and
   * from then on completely independent of the original.
   */
  async copyAsFork(id: string, callerId: string): Promise<Recipe | null> {
    return inTransaction(() => this.copyAsForkInTx(id, callerId))
  }

  private async copyAsForkInTx(id: string, callerId: string): Promise<Recipe | null> {
    const db = this.db

    const [source] = await db
      .select()
      .from(schema.recipes)
      .where(eq(schema.recipes.id, id))
      .limit(1)
    if (!source) return null

    if (source.visibility !== 'public' && source.ownerId !== callerId) {
      const visibleOwners = await getVisibleOwnerIds(callerId)
      if (!visibleOwners.includes(source.ownerId)) return null
    }

    const full = await this.findById(id, { ownedBy: source.ownerId })
    // source row fetched above, findById cannot miss
    /* v8 ignore next -- @preserve */
    if (!full) return null

    const fork = await this.create(
      callerId,
      {
        title: full.title,
        servings: full.servings,
        category: full.category,
        tags: full.tags,
        prepTimeMin: full.prepTimeMin,
        cookTimeMin: full.cookTimeMin,
        totalTimeMin: full.totalTimeMin,
        images: full.images,
        notes: full.notes,
        yield: full.yield,
        originalLanguage: full.originalLanguage,
        translations: full.translations,
        ingredients: full.ingredients,
        steps: full.steps,
        source: full.source,
        dietaryTags: full.dietaryTags,
        nutrition: full.nutrition,
        foodTypeIds: full.foodTypeIds,
        visibility: 'private',
      },
      { dropUnknownFoodTypes: true },
    )

    await db.update(schema.recipes).set({ forkedFromId: id }).where(eq(schema.recipes.id, fork.id!))

    return this.findById(fork.id!, { ownedBy: callerId })
  }

  /**
   * Deletes the caller's recipe. Its upcoming planned dishes (today on, in the
   * user's time zone) leave every menu, as the app's confirmation promises;
   * past or cooked/skipped ones stay as history with their title snapshot (the
   * FK nulls their recipe id).
   */
  async delete(id: string, ownerId: string): Promise<boolean> {
    return inTransaction(async () => {
      const db = this.db
      const owned = await db
        .select({ id: schema.recipes.id })
        .from(schema.recipes)
        .where(and(eq(schema.recipes.id, id), eq(schema.recipes.ownerId, ownerId)))
      if (owned.length === 0) return false
      await db
        .delete(schema.menuEntries)
        .where(
          and(
            eq(schema.menuEntries.recipeId, id),
            eq(schema.menuEntries.status, 'planned'),
            gte(schema.menuEntries.date, await userToday(ownerId)),
          ),
        )
      await db.delete(schema.recipes).where(eq(schema.recipes.id, id))
      return true
    })
  }

  /** The caller's recipe saved from this link, if any (import never overwrites it). */
  async findIdBySourceUrl(ownerId: string, url: string): Promise<string | null> {
    const [row] = await this.db
      .select({ recipeId: schema.recipeSources.recipeId })
      .from(schema.recipeSources)
      .where(
        and(eq(schema.recipeSources.ownerId, ownerId), eq(schema.recipeSources.sourceUrl, url)),
      )
      .limit(1)
    return row?.recipeId ?? null
  }

  async upsert(ownerId: string, data: CreateRecipe): Promise<{ recipe: Recipe; created: boolean }> {
    return inTransaction(() => this.upsertInTx(ownerId, data))
  }

  private async upsertInTx(
    ownerId: string,
    data: CreateRecipe,
  ): Promise<{ recipe: Recipe; created: boolean }> {
    const db = this.db

    // Check for existing recipe by source
    if (data.source?.url ?? data.source?.externalId) {
      const conditions = [eq(schema.recipeSources.ownerId, ownerId)]
      const orConditions = []

      if (data.source?.url) {
        orConditions.push(eq(schema.recipeSources.sourceUrl, data.source.url))
      }
      if (data.source?.externalId) {
        orConditions.push(eq(schema.recipeSources.externalId, data.source.externalId))
      }

      // The outer check guarantees at least one of url / externalId is set
      const [existing] = await db
        .select()
        .from(schema.recipeSources)
        .where(and(...conditions, or(...orConditions)))
        .limit(1)

      if (existing) {
        const recipe = await this.update(existing.recipeId, ownerId, data)
        // the row was just matched by id; driver-contract guard
        /* v8 ignore next -- @preserve */
        if (!recipe) throw new Error('Failed to update recipe during upsert')
        return { recipe, created: false }
      }
    }

    // Insert new recipe
    const recipe = await this.create(ownerId, data)

    // Insert into recipe_sources if source has URL or externalId
    if (data.source?.url ?? data.source?.externalId) {
      await db.insert(schema.recipeSources).values({
        recipeId: recipe.id!,
        ownerId,
        sourceUrl: data.source?.url ?? null,
        externalId: data.source?.externalId ?? null,
      })
    }

    return { recipe, created: true }
  }
}

// Singleton for use in routes
export const recipeRepository = new RecipeRepository()
