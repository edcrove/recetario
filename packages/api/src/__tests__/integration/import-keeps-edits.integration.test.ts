import { describe, it, expect } from 'vitest'
import app from '../../index.js'

const skip = process.env['SKIP_INTEGRATION'] === 'true'
const json = { 'Content-Type': 'application/json' }

describe.skipIf(skip)('POST /v1/recipes/import-url on a link already saved', () => {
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
