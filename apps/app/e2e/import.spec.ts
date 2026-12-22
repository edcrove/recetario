import { test, expect } from './fixtures'
import { API_URL } from './env'
import { createRecipeViaApi, deleteRecipeViaApi } from './api'

// Recipe provenance (import epic story 1): a recipe with a source URL shows a
// "Fuente: {host}" link on its detail. The MCP fetch tool + createRecipe set
// source; here we assert the display end via a recipe created with a source.

test('a recipe with a source URL shows its provenance on the detail', async ({ page }) => {
  const token = await page.evaluate(() => localStorage.getItem('auth_token'))
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const res = await page.request.post(`${API_URL}/v1/recipes`, {
    headers,
    data: {
      title: `E2E Importada ${Date.now()}`,
      servings: 2,
      category: 'Cena',
      ingredients: [{ name: 'sal', quantity: 1, unit: 'g' }],
      steps: [{ text: 'Único.' }],
      source: { type: 'url', url: 'https://www.cookpad.com/receta/123' },
    },
  })
  expect(res.ok()).toBe(true)
  const recipe = (await res.json()) as { id: string }
  try {
    await page.goto(`/recipe/${recipe.id}`)
    await expect(page.getByTestId('recipe-source')).toBeVisible()
    await expect(page.getByText('Fuente: cookpad.com')).toBeVisible()
  } finally {
    await page.request.delete(`${API_URL}/v1/recipes/${recipe.id}`, { headers })
  }
})

// The API only fetches public pages, so these answer the import request in the
// browser; what the page shows and where it goes is the app's own.
test('a link shared from the phone is imported on arrival and opens the recipe', async ({
  page,
}) => {
  const recipe = await createRecipeViaApi(page)
  let sent: unknown
  await page.route('**/v1/recipes/import-url', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(recipe),
    })
  })
  try {
    const text = encodeURIComponent('Mirá esta receta (https://ejemplo.com/tarta).')
    await page.goto(`/importar?text=${text}`)
    await expect(page).toHaveURL(new RegExp(`/recipe/${recipe.id}`))
    await expect(page.getByText(recipe.title).first()).toBeVisible()
    expect(sent).toEqual({ url: 'https://ejemplo.com/tarta' })
  } finally {
    await deleteRecipeViaApi(page, recipe.id)
  }
})

test('a page without a readable recipe offers typing it in', async ({ page }) => {
  await page.route('**/v1/recipes/import-url', (route) =>
    route.fulfill({ status: 422, contentType: 'application/json', body: '{"error":"no recipe"}' }),
  )
  await page.goto('/importar')
  await page.getByTestId('import-url').fill('https://ejemplo.com/nota')
  await page.getByTestId('import-submit').click()
  await expect(page.getByTestId('import-error')).toContainText('no trae la receta')
  await page.getByTestId('import-manual').click()
  await expect(page.getByPlaceholder('Nombre de la receta')).toBeVisible()
})

test('a page that could not be fetched can be tried again', async ({ page }) => {
  await page.route('**/v1/recipes/import-url', (route) =>
    route.fulfill({ status: 502, contentType: 'application/json', body: '{}' }),
  )
  await page.goto('/importar')
  await page.getByTestId('import-url').fill('https://ejemplo.com/caida')
  await page.getByTestId('import-submit').click()
  await expect(page.getByTestId('import-error')).toContainText('No se pudo traer la página')
  await expect(page.getByTestId('import-manual')).toHaveCount(0)
  await expect(page.getByTestId('import-submit')).toBeEnabled()
})
