import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

const { mockList, mockProfile, mockPantry, mockMenu, mockSessions } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockProfile: vi.fn(async (): Promise<unknown> => ({ allergens: ['mani'] })),
  mockPantry: vi.fn(async (): Promise<unknown[]> => []),
  mockMenu: vi.fn(async (): Promise<unknown[]> => []),
  mockSessions: vi.fn(async (): Promise<unknown[]> => []),
}))
vi.mock('../db/repository.js', () => ({ recipeRepository: { list: mockList } }))
vi.mock('../db/account-repository.js', () => ({
  accountRepository: { findProfile: mockProfile },
}))
vi.mock('../db/pantry-repository.js', () => ({ pantryRepository: { list: mockPantry } }))
vi.mock('../db/export-repository.js', () => ({
  exportRepository: { menuEntries: mockMenu, cookSessions: mockSessions },
}))
vi.mock('../db/index.js', () => ({
  getDb: vi.fn(() => {
    throw new Error('DB not available in tests')
  }),
  schema: {},
}))

import { app } from '../index.js'

const KEY = 'export-test-key'
beforeAll(() => {
  process.env['DEV_API_KEY'] = KEY
})
afterAll(() => {
  delete process.env['DEV_API_KEY']
})

describe('GET /v1/export', () => {
  it('needs auth (401)', async () => {
    expect((await app.request('/v1/export')).status).toBe(401)
  })

  it('pages through every recipe and bundles the rest, as a download', async () => {
    const page = (n: number, from = 0) =>
      Array.from({ length: n }, (_, i) => ({ id: `r${from + i}` }))
    mockList.mockResolvedValueOnce(page(200)).mockResolvedValueOnce(page(3, 200))
    mockPantry.mockResolvedValueOnce([
      { id: 'p1', ownerId: 'dev', name: 'arroz' },
      { id: 'p2', ownerId: 'housemate', name: 'leche' },
    ])
    mockMenu.mockResolvedValueOnce([{ date: '2026-12-01', slot: 'Cena' }])
    mockSessions.mockResolvedValueOnce([
      { recipeId: 'r1', cookedAt: new Date('2026-12-02T20:00:00Z'), rating: 5 },
    ])
    const res = await app.request('/v1/export', { headers: { Authorization: `Bearer ${KEY}` } })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toMatch(
      /attachment; filename="recetario-\d{4}-\d{2}-\d{2}\.json"/,
    )
    const body = (await res.json()) as Record<string, unknown[]> & { format: string }
    expect(body.format).toBe('recetario-export/1')
    expect(body.recipes).toHaveLength(203)
    expect(mockList).toHaveBeenNthCalledWith(2, { ownedBy: 'dev' }, { limit: 200, offset: 200 })
    expect(body.pantry).toEqual([{ id: 'p1', ownerId: 'dev', name: 'arroz' }])
    expect(body.menu).toHaveLength(1)
    expect(body.cookSessions).toEqual([
      { recipeId: 'r1', cookedAt: '2026-12-02T20:00:00.000Z', rating: 5 },
    ])
    expect(body['profile']).toEqual({ allergens: ['mani'] })
  })
})
