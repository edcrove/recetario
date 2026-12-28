import { test, expect } from './fixtures'
import { API_URL } from './env'
import { authHeaders, createRecipeViaApi, deleteRecipeViaApi } from './api'

// ¿Qué hay en la heladera? story 3: type/pick what you have → "Podés cocinar ya"
// and "Te falta poco"; the "Tu semana" tab lists the planned week's gap and
// jumps to the shopping list.

function weekStartUTC(): string {
  const d = new Date()
  const day = d.getUTCDay()
  d.setUTCDate(d.getUTCDate() + (day === 0 ? -6 : 1 - day))
  return d.toISOString().slice(0, 10)
}
function addDaysUTC(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

test('pick/type ingredients → cook now + almost, and the weekly gap jumps to the list', async ({
  page,
}) => {
  const token = await page.evaluate(() => localStorage.getItem('auth_token'))
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const p = `zz${Math.random().toString(36).slice(2, 7)}`
  const rice = `${p}arroz`
  const chicken = `${p}pollo`
  const week = weekStartUTC()
  const today = new Date().toISOString().slice(0, 10)
  // A planned day that isn't today, so today's remaining goal is the full target.
  const mealDate = week === today ? addDaysUTC(week, 1) : week
  const created: string[] = []
  let pantryId = ''

  try {
    // A daily calorie goal so the goalFit badge can light up.
    await page.request.patch(`${API_URL}/auth/profile`, {
      headers,
      data: {
        nutritionTargets: {
          daily_calories: 600,
          daily_protein_g: 40,
          daily_carbs_g: 20,
          daily_fat_g: 15,
        },
      },
    })
    // Rice in the pantry → offered as a quick-add chip.
    pantryId = (
      (await (
        await page.request.post(`${API_URL}/v1/pantry`, {
          headers,
          data: { name: rice, inStock: true },
        })
      ).json()) as { id: string }
    ).id

    const mk = async (title: string, ings: string[], nutrition?: object) =>
      (
        (await (
          await page.request.post(`${API_URL}/v1/recipes`, {
            headers,
            data: {
              title,
              servings: 1,
              category: 'Cena',
              ingredients: ings.map((name) => ({ name, quantity: 1, unit: 'unit' })),
              steps: [{ text: 'Cocinar.' }],
              ...(nutrition ? { nutrition } : {}),
            },
          })
        ).json()) as { id: string }
      ).id

    // Cookable from rice alone, with nutrition close to the 600 kcal goal → "dentro".
    const cookId = await mk(`${p} Arroz listo`, [rice], {
      calories: 520,
      protein_g: 30,
      carbs_g: 60,
      fat_g: 10,
    })
    // Needs chicken too → "Te falta poco".
    const almostId = await mk(`${p} Arroz con pollo`, [rice, chicken])
    created.push(cookId, almostId)
    await page.request.post(`${API_URL}/v1/menu`, {
      headers,
      data: { date: mealDate, slot: 'Cena', recipeId: almostId, servings: 1 },
    })

    // From home into the screen.
    await page.goto('/')
    await page.getByTestId('home-heladera-button').click()
    await expect(page.getByTestId('heladera-input')).toBeVisible()

    // Pick rice from the pantry chips, and type a second ingredient.
    await page.getByTestId(`heladera-pantry-chip-${pantryId}`).click()
    await expect(page.getByTestId(`heladera-have-${rice}`)).toBeVisible()
    await page.getByTestId('heladera-input').fill(`${p}sal`)
    await page.getByTestId('heladera-add').click()
    await expect(page.getByTestId(`heladera-have-${p}sal`)).toBeVisible()

    // Rice alone → the rice recipe is cookable now, with macro strip + goal badge.
    await expect(page.getByTestId('heladera-cookable')).toBeVisible()
    const cookCard = page.getByTestId(`heladera-recipe-${cookId}`)
    await expect(cookCard).toBeVisible()
    await expect(cookCard.getByText(/520 kcal/)).toBeVisible()
    await expect(page.getByTestId(`heladera-goalfit-${cookId}`)).toBeVisible()
    // The chicken recipe is "te falta poco".
    await expect(page.getByTestId('heladera-almost')).toBeVisible()
    await expect(page.getByTestId(`heladera-recipe-${almostId}`)).toBeVisible()

    // Remove both picked ingredients → back to the empty prompt.
    await page.getByTestId(`heladera-have-${p}sal`).click()
    await page.getByTestId(`heladera-have-${rice}`).click()
    await expect(page.getByText(/Escribí lo que tenés en casa/)).toBeVisible()

    // Tu semana: the planned meal is incomplete (empty pantry for chicken) → to the list.
    await page.getByTestId('heladera-tab-semana').click()
    await expect(page.getByText('Incompleta').first()).toBeVisible()
    await page.getByTestId('heladera-add-to-list').click()
    await expect(page).toHaveURL(/shopping-list/)
  } finally {
    await page.request.delete(`${API_URL}/v1/menu/${mealDate}/Cena`, { headers })
    if (pantryId) await page.request.delete(`${API_URL}/v1/pantry/${pantryId}`, { headers })
    for (const id of created) await page.request.delete(`${API_URL}/v1/recipes/${id}`, { headers })
  }
})

// 2026-10-02 review: adding what was missing to the pantry only refreshed the
// pantry, so going back to "Tu semana" kept saying "falta: …" (30s cache).
test('buying what a planned meal lacks makes it cookable in Tu semana right away', async ({
  page,
}) => {
  const token = await page.evaluate(() => localStorage.getItem('auth_token'))
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const missing = `zz${Math.random().toString(36).slice(2, 7)}queso`
  const week = weekStartUTC()
  const recipeId = (
    (await (
      await page.request.post(`${API_URL}/v1/recipes`, {
        headers,
        data: {
          title: `E2E Falta ${missing}`,
          servings: 1,
          category: 'Cena',
          ingredients: [{ name: missing, quantity: 1, unit: 'unit' }],
          steps: [{ text: 'Cocinar.' }],
        },
      })
    ).json()) as { id: string }
  ).id
  await page.request.post(`${API_URL}/v1/menu`, {
    headers,
    data: { date: week, slot: 'Cena', recipeId, servings: 1 },
  })
  try {
    await page.goto('/')
    await page.getByTestId('home-heladera-button').click()
    await page.getByTestId('heladera-tab-semana').click()
    const meal = page.locator('[data-testid^="heladera-meal-"]', {
      hasText: `E2E Falta ${missing}`,
    })
    await expect(meal).toContainText(`falta: ${missing}`)

    // In-app (no reload, so the cache is what's on screen): buy it, come back
    await page.getByTestId('nav-pantry').click()
    await page.getByTestId('pantry-new-name').fill(missing)
    await page.getByTestId('pantry-add').click()
    await expect(page.locator('[data-testid^="pantry-item-"]', { hasText: missing })).toBeVisible()
    await page.getByTestId('nav-recipes').click()
    await page.getByTestId('home-heladera-button').click()
    await page.getByTestId('heladera-tab-semana').click()
    await expect(meal).toContainText('Cocinable')
    await expect(meal).not.toContainText('falta:')
  } finally {
    await page.request.delete(`${API_URL}/v1/menu/${week}/Cena/${recipeId}`, { headers })
    const items = (await (await page.request.get(`${API_URL}/v1/pantry`, { headers })).json()) as {
      id: string
      name: string
    }[]
    for (const i of items.filter((i) => i.name === missing))
      await page.request.delete(`${API_URL}/v1/pantry/${i.id}`, { headers })
    await page.request.delete(`${API_URL}/v1/recipes/${recipeId}`, { headers })
  }
})

test("a suggestion says who can't eat it, and opens its recipe", async ({ page }) => {
  const headers = await authHeaders(page)
  const typed = `zz${Math.random().toString(36).slice(2, 7)}arroz`
  const recipe = await createRecipeViaApi(page, {
    ingredients: [
      { name: typed, quantity: 1, unit: 'unit' },
      { name: 'huevo', quantity: 1, unit: 'unit' },
    ],
  })
  await page.request.patch(`${API_URL}/auth/profile`, {
    headers,
    data: { allergens: ['huevo'], dietaryRestrictions: ['vegano'] },
  })
  try {
    await page.goto('/heladera')
    await page.getByTestId('heladera-input').fill(typed)
    await page.getByTestId('heladera-add').click()
    const conflict = page.getByTestId(`heladera-conflict-${recipe.id}`)
    await expect(conflict).toContainText('Huevo')
    await expect(conflict).toContainText('no apta Vegano')
    await page.getByTestId(`heladera-recipe-${recipe.id}`).click()
    await expect(page).toHaveURL(new RegExp(`/recipe/${recipe.id}`))
    await expect(page.getByTestId('recipe-detail-cook')).toBeVisible()
  } finally {
    await page.request.patch(`${API_URL}/auth/profile`, {
      headers,
      data: { allergens: [], dietaryRestrictions: [] },
    })
    await deleteRecipeViaApi(page, recipe.id)
  }
})

test('failed suggestions and a failed week each say so, and Reintentar recovers', async ({
  page,
}) => {
  let failing = true
  const fail = (route: import('@playwright/test').Route) =>
    failing
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
      : route.fallback()
  await page.route('**/v1/suggestions/**', fail)
  await page.route('**/v1/menu/missing-ingredients*', fail)
  await page.goto('/heladera')
  await page.getByTestId('heladera-input').fill('zzznadaconesto')
  await page.getByTestId('heladera-add').click()
  await expect(page.getByText('No se pudieron cargar las sugerencias.')).toBeVisible({
    timeout: 15000,
  })
  failing = false
  await page.getByTestId('error-retry').click()
  await expect(page.getByText('Con eso no encontré recetas. Probá agregar algo más.')).toBeVisible()

  failing = true
  await page.getByTestId('heladera-tab-semana').click()
  await expect(page.getByText('No se pudo cargar tu semana.')).toBeVisible({ timeout: 15000 })
  failing = false
  await page.getByTestId('error-retry').click()
  await expect(page.getByText('No se pudo cargar tu semana.')).toHaveCount(0)
})
