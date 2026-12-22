import { describe, it, expect, beforeAll } from 'vitest'

const skip = process.env['SKIP_INTEGRATION'] === 'true'
import app from '../../index.js'
import { TEST_API_KEY, resetTestDb } from './globalSetup.js'
import { getDb, schema } from '../../db/index.js'
import { HIDDEN_RECIPE_TITLE } from '../../db/menu-repository.js'

const auth = `Bearer ${TEST_API_KEY}`

async function register(email: string): Promise<{ token: string }> {
  const res = await app.request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' }),
  })
  return { token: (await res.json()).token as string }
}

const baseRecipe = {
  title: 'Menu Integration Pasta',
  servings: 4,
  category: 'Cena' as const,
  ingredients: [
    { name: 'pasta', quantity: 200, unit: 'g' as const },
    { name: 'tomato sauce', quantity: 400, unit: 'g' as const },
  ],
  steps: [{ text: 'Boil pasta.' }],
}

describe.skipIf(skip).sequential('Menu integration tests', () => {
  let recipeId: string

  beforeAll(async () => {
    await resetTestDb()

    // Create a recipe to reference in menu entries
    const res = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify(baseRecipe),
    })
    const body = await res.json()
    recipeId = body.id
  })

  it('POST /v1/menu adds a menu entry (200)', async () => {
    const res = await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        date: '2026-07-07',
        slot: 'Cena',
        recipeId,
        servings: 4,
      }),
    })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.date).toBe('2026-07-07')
    expect(body.slot).toBe('Cena')
    expect(body.recipeId).toBe(recipeId)
    expect(body.servings).toBe(4)
    expect(body.recipeName).toBe('Menu Integration Pasta')
  })

  it('POST /v1/menu upserts (same slot, different recipe not needed — updates servings)', async () => {
    const res = await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        date: '2026-07-07',
        slot: 'Cena',
        recipeId,
        servings: 2,
      }),
    })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.servings).toBe(2)
  })

  it('GET /v1/menu returns week entries', async () => {
    const res = await app.request('/v1/menu?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body)).toBe(true)
    expect(body.length).toBeGreaterThan(0)
    expect(body[0].slot).toBe('Cena')
  })

  it('GET /v1/menu returns empty array for week with no entries', async () => {
    const res = await app.request('/v1/menu?weekStart=2020-01-06', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it('DELETE /v1/menu/:date/:slot removes entry (204)', async () => {
    const res = await app.request('/v1/menu/2026-07-07/Cena', {
      method: 'DELETE',
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(204)
  })

  it('DELETE /v1/menu/:date/:slot returns 404 for missing entry', async () => {
    const res = await app.request('/v1/menu/2026-07-07/Cena', {
      method: 'DELETE',
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(404)
  })

  it('GET /v1/menu returns empty after delete', async () => {
    const res = await app.request('/v1/menu?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it('POST /v1/menu without servings: 1 for a legacy API-key owner (no profile)', async () => {
    const res = await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        date: '2026-07-08',
        slot: 'Almuerzo',
        recipeId,
      }),
    })

    expect(res.status).toBe(200)
    expect((await res.json()).servings).toBe(1)
  })

  it('GET /v1/menu/shopping-list returns aggregated ingredients', async () => {
    // Add another entry for the same week to test aggregation
    await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({ date: '2026-07-09', slot: 'Cena', recipeId, servings: 4 }),
    })

    const res = await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    const list = await res.json()
    expect(Array.isArray(list)).toBe(true)
    // Should have aggregated ingredients from the recipe entries
    expect(list.length).toBeGreaterThan(0)
    const pasta = list.find((i: { ingredient: string }) => i.ingredient === 'pasta')
    expect(pasta).toBeDefined()
    expect(pasta.unit).toBe('g')
  })

  it('GET /v1/menu/shopping-list tags each item with an aisle and an unchecked default', async () => {
    const res = await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })
    const list = await res.json()
    const pasta = list.find((i: { ingredient: string }) => i.ingredient === 'pasta')
    expect(pasta.aisle).toBe('almacen')
    expect(pasta.key).toBe('pasta')
    expect(pasta.checked).toBe(false)
  })

  it('combines ingredient synonyms into one canonical line while distinct cuts stay apart', async () => {
    const week = '2026-08-03' // a Monday, isolated from the other menu tests
    const mk = async (title: string, ingredient: string) => {
      const r = await app.request('/v1/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({
          title,
          servings: 1,
          category: 'Cena',
          ingredients: [{ name: ingredient, quantity: 200, unit: 'g' }],
          steps: [{ text: 'Cocinar.' }],
        }),
      })
      return (await r.json()).id as string
    }
    // Two recipes use different words for chicken breast; a third uses a thigh.
    const supremaId = await mk('Suprema Recipe', 'Suprema de pollo')
    const pechugaId = await mk('Pechuga Recipe', 'Pechuga')
    const musloId = await mk('Muslo Recipe', 'Muslo de pollo')
    for (const [i, id] of [supremaId, pechugaId, musloId].entries()) {
      await app.request('/v1/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ date: week, slot: 'Cena', recipeId: id, servings: 1 }),
      })
      void i
    }

    const res = await app.request(`/v1/menu/shopping-list?weekStart=${week}`, {
      headers: { Authorization: auth },
    })
    const list = (await res.json()) as { ingredient: string; quantity: number; key: string }[]
    const pollo = list.find((i) => i.ingredient === 'Pollo')
    expect(pollo).toBeDefined()
    expect(pollo!.key).toBe('pollo')
    expect(pollo!.quantity).toBe(400) // suprema 200g + pechuga 200g combined
    // the thigh is a separate canonical, not merged into pollo
    const muslo = list.find((i) => i.key === 'muslo de pollo')
    expect(muslo).toBeDefined()
    expect(list.filter((i) => i.key === 'pollo')).toHaveLength(1)
  })

  it('flags shopping-list items already in the in-stock pantry', async () => {
    const week = '2026-09-07' // a Monday, isolated
    const recipe = await (
      await app.request('/v1/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({
          title: 'Pantry Match Recipe',
          servings: 1,
          category: 'Cena',
          ingredients: [
            { name: 'Arroz', quantity: 100, unit: 'g' },
            { name: 'Sal', quantity: null, unit: null },
          ],
          steps: [{ text: 'Cocinar.' }],
        }),
      })
    ).json()
    await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({ date: week, slot: 'Cena', recipeId: recipe.id, servings: 1 }),
    })
    // Household has rice in stock, but salt is marked out of stock.
    await app.request('/v1/pantry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({ name: 'arroz', inStock: true }),
    })
    await app.request('/v1/pantry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({ name: 'sal', inStock: false }),
    })

    const list = (await (
      await app.request(`/v1/menu/shopping-list?weekStart=${week}`, {
        headers: { Authorization: auth },
      })
    ).json()) as { key: string; pantryMatch: boolean }[]
    expect(list.find((i) => i.key === 'arroz')?.pantryMatch).toBe(true)
    expect(list.find((i) => i.key === 'sal')?.pantryMatch).toBe(false)
  })

  it('GET /v1/menu/missing-ingredients diffs the planned week against the pantry', async () => {
    const week = '2026-10-05' // a Monday, isolated
    const mk = async (title: string, ings: string[]) =>
      (await (
        await app.request('/v1/recipes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: auth },
          body: JSON.stringify({
            title,
            servings: 1,
            category: 'Cena',
            ingredients: ings.map((name) => ({ name, quantity: 1, unit: 'unit' })),
            steps: [{ text: 'Cocinar.' }],
          }),
        })
      ).json()) as { id: string }

    const cookable = await mk('Solo arroz', ['Arroz'])
    const incompleta = await mk('Arroz con pollo', ['Arroz', 'Pollo'])
    for (const id of [cookable.id, incompleta.id]) {
      await app.request('/v1/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ date: week, slot: 'Cena', recipeId: id, servings: 1 }),
      })
    }
    // Only rice is in stock.
    await app.request('/v1/pantry/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({ items: [{ name: 'Arroz', inStock: true }] }),
    })

    const body = (await (
      await app.request(`/v1/menu/missing-ingredients?weekStart=${week}`, {
        headers: { Authorization: auth },
      })
    ).json()) as {
      missing: { key: string }[]
      meals: { recipeId: string; cookable: boolean; missingIngredients: string[] }[]
    }

    // Combined missing has pollo but not the in-stock arroz.
    expect(body.missing.some((m) => m.key === 'pollo')).toBe(true)
    expect(body.missing.some((m) => m.key === 'arroz')).toBe(false)
    // The rice-only meal is cookable; the other is not (missing pollo).
    expect(body.meals.find((m) => m.recipeId === cookable.id)?.cookable).toBe(true)
    const incompletaMeal = body.meals.find((m) => m.recipeId === incompleta.id)!
    expect(incompletaMeal.cookable).toBe(false)
    expect(incompletaMeal.missingIngredients).toContain('Pollo')
  })

  it('PUT /v1/menu/shopping-list/check persists a check across reloads and can be undone', async () => {
    const check = (checked: boolean) =>
      app.request('/v1/menu/shopping-list/check', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ weekStart: '2026-07-07', key: 'pasta', checked }),
      })

    const put = await check(true)
    expect(put.status).toBe(200)
    expect(await put.json()).toEqual({ ok: true })

    let list = await (
      await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
        headers: { Authorization: auth },
      })
    ).json()
    expect(list.find((i: { ingredient: string }) => i.ingredient === 'pasta').checked).toBe(true)

    // Unchecking flips it back (upsert on the same owner/week/key row)
    await check(false)
    list = await (
      await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
        headers: { Authorization: auth },
      })
    ).json()
    expect(list.find((i: { ingredient: string }) => i.ingredient === 'pasta').checked).toBe(false)
  })

  it('GET /v1/menu/shopping-list returns empty for week with no menu', async () => {
    const res = await app.request('/v1/menu/shopping-list?weekStart=2020-01-06', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it('GET /v1/menu/shopping-list handles null-quantity ("to taste") ingredients', async () => {
    // Create a recipe with a null-quantity ingredient
    const recipeWithNullQty = {
      title: 'Salt Test Recipe',
      servings: 2,
      category: 'Cena' as const,
      ingredients: [
        { name: 'pasta', quantity: 100, unit: 'g' as const },
        { name: 'salt', quantity: null, unit: null }, // to taste
      ],
      steps: [{ text: 'Cook.' }],
    }
    const createRes = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify(recipeWithNullQty),
    })
    const { id: saltRecipeId } = await createRes.json()

    await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        date: '2026-07-10',
        slot: 'Cena',
        recipeId: saltRecipeId,
        servings: 2,
      }),
    })

    const res = await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })

    expect(res.status).toBe(200)
    const list = await res.json()
    const salt = list.find((i: { ingredient: string }) => i.ingredient === 'salt')
    expect(salt).toBeDefined()
    expect(salt.quantity).toBeNull()
  })

  it('getScaledIngredients: scales qty by entryServings/recipeServings exactly', async () => {
    // Recipe has 200g pasta for 4 servings. Entry orders 8 servings → expect 400g.
    const createRes = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        title: 'Scale Test Recipe',
        servings: 4,
        category: 'Cena',
        ingredients: [{ name: 'scale-pasta', quantity: 200, unit: 'g' }],
        steps: [],
      }),
    })
    const scaleRecipe = (await createRes.json()) as { id: string }

    await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        date: '2026-07-10',
        slot: 'Almuerzo',
        recipeId: scaleRecipe.id,
        servings: 8,
      }),
    })

    const res = await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })
    const list = await res.json()
    const item = (
      list as { ingredient: string; quantity: number | null; unit: string | null }[]
    ).find((i) => i.ingredient === 'scale-pasta')
    expect(item).toBeDefined()
    expect(item?.quantity).toBe(400) // 200 * (8/4)
    expect(item?.unit).toBe('g')
  })

  // Regression test for GitHub issue #44: the shopping list must only include
  // ingredients from entries dated within [weekStart, weekStart+6] inclusive —
  // entries from the adjacent week (day before weekStart, or day after
  // weekStart+6) must never leak in.
  it('getScaledIngredients: excludes entries from the adjacent week (day before/after)', async () => {
    const createRes = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        title: 'Adjacent Week Recipe',
        servings: 1,
        category: 'Cena',
        ingredients: [{ name: 'adjacent-week-marker', quantity: 1, unit: 'unit' }],
        steps: [],
      }),
    })
    const adjacentRecipe = (await createRes.json()) as { id: string }

    // Day before weekStart (2026-07-06) and day after weekStart+6 (2026-07-14)
    // both fall outside the [2026-07-07, 2026-07-13] window.
    for (const date of ['2026-07-06', '2026-07-14']) {
      await app.request('/v1/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ date, slot: 'Almuerzo', recipeId: adjacentRecipe.id, servings: 1 }),
      })
    }

    const res = await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
      headers: { Authorization: auth },
    })
    const list = (await res.json()) as { ingredient: string }[]
    expect(list.find((i) => i.ingredient === 'adjacent-week-marker')).toBeUndefined()
  })

  // Mutation testing (2026-10-01): turning the window's inclusive ends into
  // exclusive ones (Monday or Sunday dropping out) survived every test.
  it('includes the first and the last day of the week (Monday and Sunday)', async () => {
    const createRes = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        title: 'Week Edge Recipe',
        servings: 1,
        category: 'Cena',
        ingredients: [{ name: 'week-edge-marker', quantity: 1, unit: 'unit' }],
        steps: [],
      }),
    })
    const edgeRecipe = (await createRes.json()) as { id: string }
    for (const date of ['2026-07-07', '2026-07-13']) {
      const res = await app.request('/v1/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ date, slot: 'Cena', recipeId: edgeRecipe.id, servings: 1 }),
      })
      expect(res.ok).toBe(true)
    }

    const week = (await (
      await app.request('/v1/menu?weekStart=2026-07-07', { headers: { Authorization: auth } })
    ).json()) as { date: string; recipeId: string }[]
    const edgeDates = week.filter((e) => e.recipeId === edgeRecipe.id).map((e) => e.date)
    expect(edgeDates.sort()).toEqual(['2026-07-07', '2026-07-13'])

    const list = (await (
      await app.request('/v1/menu/shopping-list?weekStart=2026-07-07', {
        headers: { Authorization: auth },
      })
    ).json()) as { ingredient: string; quantity: number }[]
    expect(list.find((i) => i.ingredient === 'week-edge-marker')?.quantity).toBe(2)
  })
})

// Story: day nutrition rollup (nutrition-goals epic story 2).
describe.skipIf(skip).sequential('Day nutrition rollup', () => {
  let token: string
  let recipeWithNutrition: string
  let recipeNoNutrition: string
  const authFor = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` })

  beforeAll(async () => {
    await resetTestDb()
    // A real registered user (uuid) — the API-key owner has no users row, so it
    // can't own a profile (user_profiles.user_id is a uuid FK).
    const reg = await app.request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `nutri-${Date.now()}@example.com`, password: 'password123' }),
    })
    token = (await reg.json()).token

    await app.request('/auth/profile', {
      method: 'PATCH',
      headers: authFor(),
      body: JSON.stringify({
        nutritionTargets: {
          daily_calories: 2000,
          daily_protein_g: 100,
          daily_carbs_g: 250,
          daily_fat_g: 70,
        },
      }),
    })

    const withN = await app.request('/v1/recipes', {
      method: 'POST',
      headers: authFor(),
      body: JSON.stringify({
        title: 'Con Nutrición',
        servings: 2,
        category: 'Almuerzo',
        ingredients: [{ name: 'x', quantity: 1, unit: 'g' }],
        steps: [{ text: 'a' }],
        nutrition: { calories: 500, protein_g: 30, carbs_g: 50, fat_g: 15 },
      }),
    })
    recipeWithNutrition = (await withN.json()).id

    const noN = await app.request('/v1/recipes', {
      method: 'POST',
      headers: authFor(),
      body: JSON.stringify({
        title: 'Sin Nutrición',
        servings: 2,
        category: 'Cena',
        ingredients: [{ name: 'y', quantity: 1, unit: 'g' }],
        steps: [{ text: 'b' }],
      }),
    })
    recipeNoNutrition = (await noN.json()).id
  })

  it('rolls up the day with a signed delta and partial flag', async () => {
    const date = '2026-08-03'
    await app.request('/v1/menu', {
      method: 'POST',
      headers: authFor(),
      body: JSON.stringify({ date, slot: 'Almuerzo', recipeId: recipeWithNutrition, servings: 3 }),
    })
    await app.request('/v1/menu', {
      method: 'POST',
      headers: authFor(),
      body: JSON.stringify({ date, slot: 'Cena', recipeId: recipeNoNutrition, servings: 1 }),
    })

    const res = await app.request(`/v1/menu/day-nutrition?date=${date}`, { headers: authFor() })
    expect(res.status).toBe(200)
    const body = await res.json()
    // One person's portion (500/serving) even though 3 servings are planned;
    // the no-nutrition Cena is excluded.
    expect(body.totals.calories).toBe(500)
    expect(body.delta.calories).toBe(-1500)
    expect(body.partial).toBe(true)
    expect(body.missingCount).toBe(1)
    expect(
      body.byMeal.find((m: { mealCategory: string }) => m.mealCategory === 'Almuerzo'),
    ).toBeTruthy()
  })

  it('a skipped meal stays as history but leaves the intake; cooked still counts', async () => {
    const date = '2026-08-04'
    const post = await app.request('/v1/menu', {
      method: 'POST',
      headers: authFor(),
      body: JSON.stringify({ date, slot: 'Almuerzo', recipeId: recipeWithNutrition, servings: 2 }),
    })
    expect((await post.json()).status).toBe('planned')

    const skip = await app.request(`/v1/menu/${date}/Almuerzo/${recipeWithNutrition}`, {
      method: 'PATCH',
      headers: authFor(),
      body: JSON.stringify({ status: 'skipped' }),
    })
    expect((await skip.json()).status).toBe('skipped')
    let day = await (
      await app.request(`/v1/menu/day-nutrition?date=${date}`, { headers: authFor() })
    ).json()
    expect(day.totals.calories).toBe(0)

    const week = (await (
      await app.request('/v1/menu?weekStart=2026-08-03', { headers: authFor() })
    ).json()) as { date: string; status: string }[]
    expect(week.find((e) => e.date === date)?.status).toBe('skipped')

    await app.request(`/v1/menu/${date}/Almuerzo/${recipeWithNutrition}`, {
      method: 'PATCH',
      headers: authFor(),
      body: JSON.stringify({ status: 'cooked' }),
    })
    day = await (
      await app.request(`/v1/menu/day-nutrition?date=${date}`, { headers: authFor() })
    ).json()
    expect(day.totals.calories).toBe(500)
  })

  it('returns zeros and a full negative delta for an empty day', async () => {
    const res = await app.request('/v1/menu/day-nutrition?date=2026-08-15', { headers: authFor() })
    const body = await res.json()
    expect(body.totals.calories).toBe(0)
    expect(body.delta.calories).toBe(-2000)
    expect(body.partial).toBe(false)
  })

  it('a registered user without goals set gets a null target', async () => {
    const reg = await app.request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `sin-goals-${Date.now()}@example.com`,
        password: 'password123',
      }),
    })
    const t = (await reg.json()).token
    const res = await app.request('/v1/menu/day-nutrition?date=2026-08-03', {
      headers: { Authorization: `Bearer ${t}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.target).toBeNull()
    expect(body.delta).toBeNull()
  })

  it('an API-key (non-uuid) owner gets no target instead of a DB error', async () => {
    // 'test-owner' is not a uuid → the profile lookup must be skipped, not crash
    const res = await app.request('/v1/menu/day-nutrition?date=2026-08-03', {
      headers: { Authorization: `Bearer ${TEST_API_KEY}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.target).toBeNull()
    expect(body.delta).toBeNull()
  })
})

describe.skipIf(skip).sequential('Menu — cross-tenant recipe leak (IDOR)', () => {
  let victim: { token: string }
  let attacker: { token: string }
  let privateRecipeId: string
  // Distinctive strings so a leak is unambiguous across title/ingredients/nutrition.
  const SECRET_TITLE = 'Secreto de la abuela'
  const SECRET_INGREDIENT = 'Trufa negra secretísima'
  const week = '2026-07-06' // a Monday

  const attackerAuth = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${attacker.token}`,
  })

  beforeAll(async () => {
    await resetTestDb()
    victim = await register(`menu-victima-${Date.now()}@example.com`)
    attacker = await register(`menu-atacante-${Date.now()}@example.com`)

    // Victim owns a PRIVATE recipe with distinctive ingredient + nutrition;
    // attacker shares no household with them.
    const rec = await app.request('/v1/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${victim.token}` },
      body: JSON.stringify({
        title: SECRET_TITLE,
        servings: 2,
        category: 'Cena',
        visibility: 'private',
        ingredients: [{ name: SECRET_INGREDIENT, quantity: 50, unit: 'g' }],
        steps: [{ text: 'Cocinar en secreto.' }],
        nutrition: { calories: 777, protein_g: 33, carbs_g: 44, fat_g: 22 },
      }),
    })
    privateRecipeId = (await rec.json()).id

    // The API refuses to plan a recipe the caller can't see (below). Rows
    // planted before that rule — or by a member of two households, with the
    // title snapshot of the other one — can still exist, so plant one straight
    // in the DB and check every read stays blind to it.
    const me = await (
      await app.request('/auth/me', { headers: { Authorization: `Bearer ${attacker.token}` } })
    ).json()
    await getDb().insert(schema.menuEntries).values({
      ownerId: me.id,
      date: week,
      slot: 'Cena',
      recipeId: privateRecipeId,
      recipeTitle: SECRET_TITLE,
      servings: 2,
    })
  })

  // Auditar 2026-10-03: this used to answer 200 and create the entry, and a
  // missing id answered 400, so the status told whether a private id existed.
  it('POST /v1/menu refuses a recipe the caller cannot see, same as a missing one', async () => {
    for (const recipeId of [privateRecipeId, '00000000-0000-4000-8000-000000000000']) {
      const res = await app.request('/v1/menu', {
        method: 'POST',
        headers: attackerAuth(),
        body: JSON.stringify({ date: week, slot: 'Almuerzo', recipeId, servings: 2 }),
      })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Recipe not found' })
    }
    const wk = await (
      await app.request(`/v1/menu?weekStart=${week}`, { headers: attackerAuth() })
    ).json()
    expect(wk.filter((e: { slot: string }) => e.slot === 'Almuerzo')).toEqual([])
  })

  it('GET /v1/menu (week view) shows a neutral name, never the victim title', async () => {
    const res = await app.request(`/v1/menu?weekStart=${week}`, { headers: attackerAuth() })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(JSON.stringify(body)).not.toContain(SECRET_TITLE)
    const entry = body.find((e: { recipeId: string }) => e.recipeId === privateRecipeId)
    expect(entry?.recipeName).toBe(HIDDEN_RECIPE_TITLE)
  })

  it('GET /v1/menu/shopping-list does not leak the victim ingredients', async () => {
    const res = await app.request(`/v1/menu/shopping-list?weekStart=${week}`, {
      headers: attackerAuth(),
    })
    expect(res.status).toBe(200)
    const list = await res.json()
    expect(JSON.stringify(list)).not.toContain(SECRET_INGREDIENT)
  })

  it('GET /v1/menu/nutrition does not leak the victim macros', async () => {
    const res = await app.request(`/v1/menu/nutrition?weekStart=${week}`, {
      headers: attackerAuth(),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    // The planted entry contributes nothing → no day carries the secret 777 kcal.
    expect(JSON.stringify(body)).not.toContain('777')
  })

  it('GET /v1/menu/day-nutrition does not leak the victim macros', async () => {
    const res = await app.request(`/v1/menu/day-nutrition?date=${week}`, {
      headers: attackerAuth(),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(JSON.stringify(body)).not.toContain('777')
  })

  it('PATCH servings does not re-resolve the victim title', async () => {
    const res = await app.request(`/v1/menu/${week}/Cena/${privateRecipeId}`, {
      method: 'PATCH',
      headers: attackerAuth(),
      body: JSON.stringify({ servings: 3 }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.recipeName).toBe(HIDDEN_RECIPE_TITLE)
    expect(JSON.stringify(body)).not.toContain(SECRET_TITLE)
  })

  it('the owner still sees their own title, ingredients and nutrition', async () => {
    await app.request('/v1/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${victim.token}` },
      body: JSON.stringify({ date: week, slot: 'Cena', recipeId: privateRecipeId, servings: 2 }),
    })
    const wk = await (
      await app.request(`/v1/menu?weekStart=${week}`, {
        headers: { Authorization: `Bearer ${victim.token}` },
      })
    ).json()
    expect(wk.find((e: { recipeId: string }) => e.recipeId === privateRecipeId)?.recipeName).toBe(
      SECRET_TITLE,
    )
    const list = await (
      await app.request(`/v1/menu/shopping-list?weekStart=${week}`, {
        headers: { Authorization: `Bearer ${victim.token}` },
      })
    ).json()
    expect(JSON.stringify(list)).toContain(SECRET_INGREDIENT)
  })
})

// 2026-10-02 review: a dish planned without servings (the agent's addToMenu)
// got 1 portion, ignoring the profile's "Porciones por defecto".
describe.skipIf(skip).sequential('Menu — default portions come from the profile', () => {
  async function planWithoutServings(token: string, date: string) {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    const rec = await app.request('/v1/recipes', {
      method: 'POST',
      headers,
      body: JSON.stringify(baseRecipe),
    })
    const { id } = (await rec.json()) as { id: string }
    const res = await app.request('/v1/menu', {
      method: 'POST',
      headers,
      body: JSON.stringify({ date, slot: 'Cena', recipeId: id }),
    })
    expect(res.status).toBe(200)
    return ((await res.json()) as { servings: number }).servings
  }

  it("uses the profile's default portions", async () => {
    const { token } = await register(`porciones-${Date.now()}@example.com`)
    await app.request('/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ preferredServings: 5 }),
    })
    expect(await planWithoutServings(token, '2031-01-06')).toBe(5)
  })

  it('a user without a saved preference gets 2, like the app shows', async () => {
    const { token } = await register(`sin-perfil-${Date.now()}@example.com`)
    expect(await planWithoutServings(token, '2031-01-07')).toBe(2)
  })

  it('an account with no profile row at all (older accounts) also gets 2', async () => {
    const { token } = await register(`sin-fila-${Date.now()}@example.com`)
    const me = (await (
      await app.request('/auth/me', { headers: { Authorization: `Bearer ${token}` } })
    ).json()) as { id: string }
    const { eq } = await import('drizzle-orm')
    await getDb().delete(schema.userProfiles).where(eq(schema.userProfiles.userId, me.id))
    expect(await planWithoutServings(token, '2031-01-09')).toBe(2)
  })

  it('explicit servings still win', async () => {
    const { token } = await register(`explicito-${Date.now()}@example.com`)
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    await app.request('/auth/profile', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ preferredServings: 5 }),
    })
    const rec = await app.request('/v1/recipes', {
      method: 'POST',
      headers,
      body: JSON.stringify(baseRecipe),
    })
    const { id } = (await rec.json()) as { id: string }
    const res = await app.request('/v1/menu', {
      method: 'POST',
      headers,
      body: JSON.stringify({ date: '2031-01-08', slot: 'Cena', recipeId: id, servings: 3 }),
    })
    expect(((await res.json()) as { servings: number }).servings).toBe(3)
  })
})
