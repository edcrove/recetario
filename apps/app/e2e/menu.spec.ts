import { test, expect } from './fixtures'
import { API_URL } from './env'
import { authHeaders, createRecipeViaApi, deleteRecipeViaApi } from './api'

/**
 * Weekly menu E2E flows.
 * All tests run authenticated via the auth fixture.
 */

test.describe('Menu: navigation', () => {
  test('Menú Semanal button opens menu screen', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByText(/Anterior|Siguiente/i).first()).toBeVisible()
    await expect(page.getByText('Lista de compras')).toBeVisible()
  })

  test('week navigation shows previous and next buttons', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByText('‹ Anterior')).toBeVisible()
    await expect(page.getByText('Siguiente ›')).toBeVisible()
  })

  test('clicking Anterior changes the week — Siguiente becomes active', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByText('‹ Anterior')).toBeVisible()
    const label = page.getByTestId('menu-week-label')
    const initial = await label.textContent()
    // Navigate to previous week: the label changes, and Siguiente brings it back
    await page.getByText('‹ Anterior').click()
    await expect(label).not.toHaveText(initial ?? '')
    await page.getByText('Siguiente ›').click()
    await expect(label).toHaveText(initial ?? '')
  })
})

test.describe('Menu: add recipe to slot', () => {
  test('+ Agregar opens recipe picker', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByTestId(/^menu-add-/).first()).toBeVisible()
    await page
      .getByTestId(/^menu-add-/)
      .first()
      .click()
    // Recipe picker should open
    await expect(page.getByPlaceholder('Buscar receta...')).toBeVisible()
  })

  test('recipe picker has servings stepper', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByTestId(/^menu-add-/).first()).toBeVisible()
    await page
      .getByTestId(/^menu-add-/)
      .first()
      .click()
    // Pick screen: search input + servings stepper
    await expect(page.getByPlaceholder('Buscar receta...')).toBeVisible()
    await expect(page.getByText('Porciones:')).toBeVisible()
  })

  // Reads the day/slot off the "+ Agregar" testID before clicking it, and the
  // recipeId off the resulting "menu-entry-*" chip afterward, so the entry
  // these tests create can be deleted in cleanup — this account's E2E
  // database persists across runs (only reset before/after the FULL suite),
  // and a leftover entry on whatever day happens to be "today" pollutes any
  // later test that expects a clean day (e.g. nutrition.spec.ts's exact-kcal
  // assertion). See the 2026-07-13 investigation: these two tests used to
  // leave a real seeded recipe on the current day/slot forever.
  async function clickFirstAddSlot(page: import('@playwright/test').Page) {
    const addBtn = page.locator('[data-testid^="menu-add-"]').first()
    await expect(addBtn).toBeVisible()
    const testId = (await addBtn.getAttribute('data-testid'))!
    const rest = testId.replace(/^menu-add-/, '') // "{day}-{slot}", day = YYYY-MM-DD
    const lastDash = rest.lastIndexOf('-')
    const day = rest.slice(0, lastDash)
    const slot = rest.slice(lastDash + 1)
    await addBtn.click()
    return { day, slot }
  }

  async function deleteEntriesInSlot(
    page: import('@playwright/test').Page,
    day: string,
    slot: string,
  ) {
    const headers = await authHeaders(page)
    const entries = page.locator(`[data-testid^="menu-entry-${day}-${slot}-"]`)
    const count = await entries.count()
    for (let i = 0; i < count; i++) {
      const testId = await entries.nth(i).getAttribute('data-testid')
      const recipeId = testId?.replace(`menu-entry-${day}-${slot}-`, '')
      if (recipeId) {
        await page.request.delete(`${API_URL}/v1/menu/${day}/${slot}/${recipeId}`, { headers })
      }
    }
  }

  // Picks one of this test's own recipes (never a seeded one that may not
  // exist), and checks the planner shows it in the slot it was added to.
  async function pickRecipe(page: import('@playwright/test').Page, title: string, id: string) {
    await expect(page.getByPlaceholder('Buscar receta...')).toBeVisible()
    await page.getByPlaceholder('Buscar receta...').fill(title)
    await page.getByTestId(`pick-recipe-${id}`).click()
    await expect(page).not.toHaveURL(/\/menu\/pick/)
  }

  test('can add a recipe to a slot', async ({ page }) => {
    const recipe = await createRecipeViaApi(page)
    await page.getByText('Menú Semanal').click()
    const { day, slot } = await clickFirstAddSlot(page)
    try {
      await pickRecipe(page, recipe.title, recipe.id)
      await expect(page.getByTestId(`menu-entry-${day}-${slot}-${recipe.id}`)).toBeVisible()
    } finally {
      await deleteEntriesInSlot(page, day, slot)
      await deleteRecipeViaApi(page, recipe.id)
    }
  })

  test('slot shows multiple recipes after adding second', async ({ page }) => {
    const first = await createRecipeViaApi(page)
    const second = await createRecipeViaApi(page)
    await page.getByText('Menú Semanal').click()
    const { day, slot } = await clickFirstAddSlot(page)
    try {
      await pickRecipe(page, first.title, first.id)
      await page.getByTestId(`menu-add-${day}-${slot}`).click()
      await pickRecipe(page, second.title, second.id)
      await expect(page.locator(`[data-testid^="menu-entry-${day}-${slot}-"]`)).toHaveCount(2)
    } finally {
      await deleteEntriesInSlot(page, day, slot)
      await deleteRecipeViaApi(page, first.id)
      await deleteRecipeViaApi(page, second.id)
    }
  })
})

test.describe('Menu: pick screen filters', () => {
  test('time and difficulty filter chips work in the picker', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.locator('[data-testid^="menu-add-"]').first()).toBeVisible()
    await page.locator('[data-testid^="menu-add-"]').first().click()
    await expect(page.getByPlaceholder('Buscar receta...')).toBeVisible()

    // Toggle filters on and off — exercises the picker's filter handlers.
    // Pick-screen chips use `pick-filter-*` testIDs so they don't collide with
    // the home screen's `filter-*` chips (still mounted in the web DOM).
    await page.getByTestId('pick-filter-time-20').click()
    await page.getByTestId('pick-filter-difficulty-fácil').click()
    await page.getByTestId('pick-filter-time-20').click()
    await page.getByTestId('pick-filter-difficulty-fácil').click()

    // Picker still functional after filtering.
    await expect(page.getByPlaceholder('Buscar receta...')).toBeVisible()
  })
})

test.describe('Menu: edit servings', () => {
  // Returns {day, slot, recipeId} when it had to add a recipe (so the caller
  // can clean it up), or null when a chip already existed (nothing to clean
  // up — this test didn't create it). Same leak class as "Menu: add recipe to
  // slot" above: this helper used to add a real seeded recipe to today's first
  // empty slot with no cleanup at all.
  async function ensureRecipeInMenu(
    page: import('@playwright/test').Page,
  ): Promise<{ day: string; slot: string; recipeId: string } | null> {
    const chip = page.locator('[data-testid^="menu-entry-"]').first()
    if ((await chip.count()) > 0) return null

    const addBtn = page.locator('[data-testid^="menu-add-"]').first()
    const addTestId = (await addBtn.getAttribute('data-testid'))!
    const rest = addTestId.replace(/^menu-add-/, '') // "{day}-{slot}", day = YYYY-MM-DD
    const lastDash = rest.lastIndexOf('-')
    const day = rest.slice(0, lastDash)
    const slot = rest.slice(lastDash + 1)

    await addBtn.click()
    const firstPickItem = page.locator('[data-testid^="pick-recipe-"]').first()
    await expect(firstPickItem).toBeVisible({ timeout: 15000 })
    const pickTestId = (await firstPickItem.getAttribute('data-testid'))!
    const recipeId = pickTestId.replace('pick-recipe-', '')
    await firstPickItem.click()
    await page.waitForURL((url) => !url.pathname.includes('/menu/pick'))
    return { day, slot, recipeId }
  }

  async function cleanupAddedEntry(
    page: import('@playwright/test').Page,
    added: { day: string; slot: string; recipeId: string } | null,
  ) {
    if (!added) return
    const headers = await authHeaders(page)
    await page.request.delete(`${API_URL}/v1/menu/${added.day}/${added.slot}/${added.recipeId}`, {
      headers,
    })
  }

  test('tapping recipe chip opens edit modal', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.locator('[data-testid^="menu-add-"]').first()).toBeVisible()
    const added = await ensureRecipeInMenu(page)

    try {
      // Click the chip using testID — triggers React's onPress via native pointer event
      const chip = page.locator('[data-testid^="menu-entry-"]').first()
      await expect(chip).toBeVisible()
      await chip.click()

      // Modal opens — identified by the save/delete testIDs
      await expect(page.getByTestId('menu-modal-save')).toBeVisible()
      await expect(page.getByTestId('menu-modal-delete')).toBeVisible()
    } finally {
      await cleanupAddedEntry(page, added)
    }
  })

  test('can update servings in modal', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.locator('[data-testid^="menu-add-"]').first()).toBeVisible()
    const added = await ensureRecipeInMenu(page)

    try {
      const chip = page.locator('[data-testid^="menu-entry-"]').first()
      await expect(chip).toBeVisible()
      await chip.click()
      await expect(page.getByTestId('menu-modal-save')).toBeVisible()

      const before = Number((await chip.innerText()).match(/(\d+) porc\./)?.[1])
      // Increment servings and save: the chip shows the new amount
      await page.getByText('+').last().click()
      await page.getByTestId('menu-modal-save').click()
      await expect(page.getByTestId('menu-modal-save')).not.toBeVisible()
      await expect(chip).toContainText(`${before + 1} porc.`)
    } finally {
      await cleanupAddedEntry(page, added)
    }
  })
})

test.describe('Menu: shopping list', () => {
  test('shopping list button from menu shows list', async ({ page }) => {
    await page.getByText('Menú Semanal').click()
    await expect(page.getByText('Lista de compras')).toBeVisible()
    await page.getByText('Lista de compras').click()
    await expect(page.getByText('Lista de Compras').first()).toBeAttached()
  })

  test('shopping list from the bottom bar opens this week', async ({ page }) => {
    await page.getByTestId('nav-shopping').click()
    await expect(page).toHaveURL(/\/menu\/shopping-list/)
    await expect(page.getByText(/Semana del/)).toBeVisible()
  })

  // Was "shows items or empty state", which could not fail. Items with real
  // quantities are asserted in journeys.spec; this pins the empty case.
  test('a week with nothing planned shows the empty shopping state', async ({ page }) => {
    await page.goto('/menu/shopping-list?weekStart=2031-01-06')
    await expect(page.getByText('No hay ingredientes para esta semana')).toBeVisible()
    await expect(page.locator('[data-testid^="shopping-item-"]')).toHaveCount(0)
  })
})

test.describe('Menu: a planned dish', () => {
  const today = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  test('opens its recipe or cook mode from the planner, with its allergen warning', async ({
    page,
  }) => {
    const headers = await authHeaders(page)
    const day = today()
    const recipe = await createRecipeViaApi(page, {
      ingredients: [{ name: 'huevo', quantity: 2, unit: 'unit' }],
    })
    await page.request.patch(`${API_URL}/auth/profile`, { headers, data: { allergens: ['huevo'] } })
    await page.request.post(`${API_URL}/v1/menu`, {
      headers,
      data: { date: day, slot: 'Cena', recipeId: recipe.id, servings: 2 },
    })
    const chip = page.getByTestId(`menu-entry-${day}-Cena-${recipe.id}`)
    try {
      await page.goto('/menu')
      await chip.click()
      await expect(page.getByTestId('allergen-badge').last()).toContainText('Huevo')
      await page.getByTestId('menu-modal-view').click()
      await expect(page).toHaveURL(new RegExp(`/recipe/${recipe.id}$`))

      await page.goto('/menu')
      await chip.click()
      await page.getByTestId('menu-modal-cook').click()
      await expect(page).toHaveURL(new RegExp(`/recipe/${recipe.id}/cook`))
      await expect(page.getByText('Paso único.')).toBeVisible()
    } finally {
      await page.request.patch(`${API_URL}/auth/profile`, { headers, data: { allergens: [] } })
      await page.request.delete(`${API_URL}/v1/menu/${day}/Cena/${recipe.id}`, { headers })
      await deleteRecipeViaApi(page, recipe.id)
    }
  })

  test('says when marking it cooked fails, and keeps it planned', async ({ page }) => {
    const headers = await authHeaders(page)
    const day = today()
    const recipe = await createRecipeViaApi(page)
    await page.request.post(`${API_URL}/v1/menu`, {
      headers,
      data: { date: day, slot: 'Cena', recipeId: recipe.id, servings: 2 },
    })
    await page.route(`**/v1/menu/${day}/Cena/${recipe.id}**`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        : route.fallback(),
    )
    try {
      await page.goto('/menu')
      await page.getByTestId(`menu-entry-${day}-Cena-${recipe.id}`).click()
      const alert = page.waitForEvent('dialog')
      await page.getByTestId('menu-modal-status-cooked').click({ noWaitAfter: true })
      const dialog = await alert
      expect(dialog.message()).toContain('No se pudo actualizar el estado.')
      await dialog.accept()
      await expect(page.getByTestId('menu-modal-status-cooked')).toBeVisible()
    } finally {
      await page.request.delete(`${API_URL}/v1/menu/${day}/Cena/${recipe.id}`, { headers })
      await deleteRecipeViaApi(page, recipe.id)
    }
  })

  test('"Ir a esta semana" returns from another week', async ({ page }) => {
    await page.goto('/menu')
    const label = page.getByTestId('menu-week-label')
    const current = (await label.textContent()) ?? ''
    await expect(page.getByTestId('menu-this-week')).toHaveCount(0)
    await page.getByText('Siguiente ›').click()
    await expect(label).not.toHaveText(current)
    await page.getByTestId('menu-this-week').click()
    await expect(label).toHaveText(current)
  })

  test("says the household's allergies are unchecked when they could not load", async ({
    page,
  }) => {
    const headers = await authHeaders(page)
    const recipe = await createRecipeViaApi(page, {
      ingredients: [{ name: 'huevo', quantity: 2, unit: 'unit' }],
    })
    await page.request.patch(`${API_URL}/auth/profile`, { headers, data: { allergens: ['huevo'] } })
    await page.route('**/v1/households/mine', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    )
    try {
      await page.goto('/')
      await page.getByPlaceholder(/buscar recetas/i).fill(recipe.title)
      const badge = page
        .getByTestId(`recipe-card-${recipe.id}`)
        .getByTestId('allergen-badge-unchecked')
      await expect(badge).toContainText('Alergias del hogar sin revisar', { timeout: 15000 })
      // What is known already is still said
      await expect(badge).toContainText('Huevo')
    } finally {
      await page.request.patch(`${API_URL}/auth/profile`, { headers, data: { allergens: [] } })
      await deleteRecipeViaApi(page, recipe.id)
    }
  })
})
