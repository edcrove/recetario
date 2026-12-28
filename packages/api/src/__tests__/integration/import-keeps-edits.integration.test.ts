import { describe, it, expect, vi } from 'vitest'

// The page download is the only thing faked: the route, repository and database are real
const { mockFetchPage } = vi.hoisted(() => ({ mockFetchPage: vi.fn() }))
vi.mock('../../import/safe-fetch.js', async (orig) => {
  const real = await orig<typeof import('../../import/safe-fetch.js')>()
  return {
    ...real,
    fetchPageHtml: (url: string) =>
      mockFetchPage.getMockImplementation() ? mockFetchPage(url) : real.fetchPageHtml(url),
  }
})

import app from '../../index.js'

const skip = process.env['SKIP_INTEGRATION'] === 'true'
const json = { 'Content-Type': 'application/json' }

describe.skipIf(skip)('POST /v1/recipes/import-url on a link already saved', () => {
  it('importing the same page twice keeps one recipe (201, then 200 with the same id)', async () => {
    const reg = (await (
      await app.request('/auth/register', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          email: `import-twice-${Date.now()}@example.com`,
          password: 'password123',
        }),
      })
    ).json()) as { token: string }
    const auth = { ...json, Authorization: `Bearer ${reg.token}` }
    const url = `https://recetas.example.com/tarta-${Date.now()}`
    const page = `<html><script type="application/ld+json">${JSON.stringify({
      '@type': 'Recipe',
      name: 'Tarta de verdura',
      recipeIngredient: ['1 atado de acelga'],
      recipeInstructions: ['Hornear 40 minutos.'],
    })}</script></html>`
    mockFetchPage.mockImplementation(async () => page)
    try {
      const post = () =>
        app.request('/v1/recipes/import-url', {
          method: 'POST',
          headers: auth,
          body: JSON.stringify({ url }),
        })
      const first = await post()
      expect(first.status).toBe(201)
      const second = await post()
      expect(second.status).toBe(200)
      const a = (await first.json()) as { id: string }
      const b = (await second.json()) as { id: string }
      expect(b.id).toBe(a.id)
      expect(mockFetchPage).toHaveBeenCalledTimes(1)
    } finally {
      mockFetchPage.mockReset()
    }
  })

  it('returns the saved recipe with the family edits, never overwriting them', async () => {
    const reg = (await (
      await app.request('/auth/register', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          email: `import-keep-${Date.now()}@example.com`,
          password: 'password123',
        }),
      })
    ).json()) as { token: string }
    const auth = { ...json, Authorization: `Bearer ${reg.token}` }
    const url = `https://recetas.example.com/guiso-${Date.now()}`
    const created = (await (
      await app.request('/v1/recipes', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          title: 'Guiso',
          servings: 4,
          category: 'Cena',
          ingredients: [{ name: 'Lentejas', quantity: 500, unit: 'g' }],
          steps: [{ text: 'Cocinar.' }],
          source: { type: 'url', url },
        }),
      })
    ).json()) as { id: string }
    // The family edits it
    const edit = await app.request(`/v1/recipes/${created.id}`, {
      method: 'PUT',
      headers: auth,
      body: JSON.stringify({
        title: 'Guiso de la abuela',
        servings: 6,
        category: 'Cena',
        ingredients: [{ name: 'Lentejas', quantity: 750, unit: 'g' }],
        steps: [{ text: 'Cocinar despacio.' }],
        source: { type: 'url', url },
      }),
    })
    expect(edit.status).toBe(200)

    const res = await app.request('/v1/recipes/import-url', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ url }),
    })
    expect(res.status).toBe(200)
    const back = (await res.json()) as { id: string; title: string; servings: number }
    expect(back).toMatchObject({ id: created.id, title: 'Guiso de la abuela', servings: 6 })

    // A link never saved is fetched: a host that does not resolve is a 502, nothing created
    const fresh = await app.request('/v1/recipes/import-url', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ url: 'https://nada.invalid/receta' }),
    })
    expect(fresh.status).toBe(502)
  })
})
