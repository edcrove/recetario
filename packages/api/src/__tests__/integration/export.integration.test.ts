import { describe, it, expect } from 'vitest'
import app from '../../index.js'

const skip = process.env['SKIP_INTEGRATION'] === 'true'
const json = { 'Content-Type': 'application/json' }

describe.skipIf(skip)('GET /v1/export', () => {
  it("exports the caller's own recipes, menu and history, and nobody else's", async () => {
    const reg = async (email: string) =>
      (
        (await (
          await app.request('/auth/register', {
            method: 'POST',
            headers: json,
            body: JSON.stringify({ email, password: 'password123' }),
          })
        ).json()) as { token: string }
      ).token
    const me = await reg(`export-${Date.now()}@example.com`)
    const other = await reg(`export-otro-${Date.now()}@example.com`)
    const auth = (t: string) => ({ ...json, Authorization: `Bearer ${t}` })
    const mk = async (t: string, title: string) =>
      (
        (await (
          await app.request('/v1/recipes', {
            method: 'POST',
            headers: auth(t),
            body: JSON.stringify({
              title,
              servings: 2,
              category: 'Cena',
              ingredients: [{ name: 'Arroz', quantity: 1, unit: 'cup' }],
              steps: [{ text: 'Hervir.' }],
            }),
          })
        ).json()) as { id: string }
      ).id
    const mine = await mk(me, 'Arroz de la casa')
    await mk(other, 'Receta ajena')
    await app.request('/v1/menu', {
      method: 'POST',
      headers: auth(me),
      body: JSON.stringify({ date: '2031-03-03', slot: 'Cena', recipeId: mine }),
    })
    await app.request('/v1/cook-sessions', {
      method: 'POST',
      headers: auth(me),
      body: JSON.stringify({ recipeId: mine, rating: 4 }),
    })

    const res = await app.request('/v1/export', { headers: auth(me) })
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      recipes: { title: string; ingredients: unknown[] }[]
      menu: { recipeId: string }[]
      cookSessions: { rating: number }[]
    }
    expect(body.recipes.map((r) => r.title)).toEqual(['Arroz de la casa'])
    expect(body.recipes[0]!.ingredients).toHaveLength(1)
    expect(body.menu.map((m) => m.recipeId)).toEqual([mine])
    expect(body.cookSessions.map((s) => s.rating)).toEqual([4])
  })
})
