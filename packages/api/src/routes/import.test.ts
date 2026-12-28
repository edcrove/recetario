import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'

const { mockFetchPage, mockUpsert, mockFindId, mockFindById } = vi.hoisted(() => ({
  mockFetchPage: vi.fn(),
  mockUpsert: vi.fn(),
  mockFindId: vi.fn(),
  mockFindById: vi.fn(),
}))
vi.mock('../import/safe-fetch.js', async (orig) => ({
  ...(await orig<typeof import('../import/safe-fetch.js')>()),
  fetchPageHtml: mockFetchPage,
}))
vi.mock('../db/repository.js', () => ({
  recipeRepository: {
    upsert: mockUpsert,
    findIdBySourceUrl: mockFindId,
    findById: mockFindById,
  },
}))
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
beforeEach(() => {
  vi.clearAllMocks()
  mockFindId.mockResolvedValue(null)
  mockUpsert.mockResolvedValue({ recipe: { id: 'r1' }, created: true })
})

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
    const res = await post({ url: 'https://cookpad.com/guiso' })
    expect(res.status).toBe(201)
    const data = mockUpsert.mock.calls[0]![1]
    expect(data.title).toBe('Guiso de lentejas')
    expect(data.ingredients[0]).toMatchObject({ name: 'lentejas', quantity: 500, unit: 'g' })
    expect(data.images).toEqual(['https://x.test/guiso.jpg'])
    expect(data.source).toMatchObject({ type: 'url', url: 'https://cookpad.com/guiso' })
  })

  it('a link already saved returns that recipe untouched, without fetching (200)', async () => {
    mockFindId.mockResolvedValue('r1')
    mockFindById.mockResolvedValue({ id: 'r1', title: 'Guiso de la abuela' })
    const res = await post({ url: 'https://cookpad.com/guiso' })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { title: string }).title).toBe('Guiso de la abuela')
    expect(mockFetchPage).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('a saved link whose recipe is gone imports it again (201)', async () => {
    mockFindId.mockResolvedValue('r-gone')
    mockFindById.mockResolvedValue(null)
    mockFetchPage.mockResolvedValue(
      ld({ name: 'Guiso', recipeIngredient: ['lentejas'], recipeInstructions: ['Cocinar.'] }),
    )
    expect((await post({ url: 'https://cookpad.com/guiso' })).status).toBe(201)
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
