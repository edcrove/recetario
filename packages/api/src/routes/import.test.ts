import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'

const { mockFetchPage, mockUpsert } = vi.hoisted(() => ({
  mockFetchPage: vi.fn(),
  mockUpsert: vi.fn(),
}))
vi.mock('../import/safe-fetch.js', async (orig) => ({
  ...(await orig<typeof import('../import/safe-fetch.js')>()),
  fetchPageHtml: mockFetchPage,
}))
vi.mock('../db/repository.js', () => ({ recipeRepository: { upsert: mockUpsert } }))
vi.mock('../db/index.js', () => ({
  getDb: vi.fn(() => {
    throw new Error('DB not available in tests')
  }),
  schema: {},
}))

import { app } from '../index.js'

const KEY = 'import-test-key'
beforeAll(() => {
  process.env['DEV_API_KEY'] = KEY
})
afterAll(() => {
  delete process.env['DEV_API_KEY']
})
beforeEach(() => vi.clearAllMocks())

const post = (body: unknown) =>
  app.request('/v1/recipes/import-url', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

const ld = (recipe: object) =>
  `<html><script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', ...recipe })}</script></html>`

describe('POST /v1/recipes/import-url', () => {
  it('saves a page with structured data (201), parsing amounts and the photo', async () => {
    mockFetchPage.mockResolvedValue(
      ld({
        name: 'Guiso de lentejas',
        recipeIngredient: ['500 g de lentejas', '1 cebolla'],
        recipeInstructions: [{ '@type': 'HowToStep', text: 'Cocinar.' }],
        image: 'https://x.test/guiso.jpg',
        recipeYield: '4',
      }),
    )
    mockUpsert.mockResolvedValue({ recipe: { id: 'r1' }, created: true })
    const res = await post({ url: 'https://cookpad.com/guiso' })
    expect(res.status).toBe(201)
    const data = mockUpsert.mock.calls[0]![1]
    expect(data.title).toBe('Guiso de lentejas')
    expect(data.ingredients[0]).toMatchObject({ name: 'lentejas', quantity: 500, unit: 'g' })
    expect(data.images).toEqual(['https://x.test/guiso.jpg'])
    expect(data.source).toMatchObject({ type: 'url', url: 'https://cookpad.com/guiso' })
  })

  it('the same link again updates it (200)', async () => {
    mockFetchPage.mockResolvedValue(
      ld({ name: 'Guiso', recipeIngredient: ['lentejas'], recipeInstructions: ['Cocinar.'] }),
    )
    mockUpsert.mockResolvedValue({ recipe: { id: 'r1' }, created: false })
    expect((await post({ url: 'https://cookpad.com/guiso' })).status).toBe(200)
  })

  it('a page without a recipe in a standard format says so (422)', async () => {
    mockFetchPage.mockResolvedValue('<html><p>Hola</p></html>')
    const res = await post({ url: 'https://blog.test/receta' })
    expect(res.status).toBe(422)
    expect(((await res.json()) as { code: string }).code).toBe('no_structured_recipe')
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('refuses links that are not public https (400) and needs auth (401)', async () => {
    expect((await post({ url: 'http://x.test/r' })).status).toBe(400)
    expect((await post({ url: 'https://192.168.0.10/r' })).status).toBe(400)
    expect(mockFetchPage).not.toHaveBeenCalled()
    const anon = await app.request('/v1/recipes/import-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://x.test' }),
    })
    expect(anon.status).toBe(401)
  })

  it('a page that cannot be fetched is a 502', async () => {
    mockFetchPage.mockRejectedValue(new Error('Fetch failed: 404'))
    const res = await post({ url: 'https://x.test/r' })
    expect(res.status).toBe(502)
  })
})
