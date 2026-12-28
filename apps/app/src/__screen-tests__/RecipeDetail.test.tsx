import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { mockDelete, mockRefreshAfter, mockRelations, mockSessions } = vi.hoisted(() => ({
  mockSessions: vi.fn().mockResolvedValue([]),
  mockDelete: vi.fn().mockResolvedValue(undefined),
  mockRefreshAfter: vi.fn(async () => []),
  mockRelations: vi.fn().mockResolvedValue([]),
}))
vi.mock('../utils/menuCache', () => ({ refreshAfter: mockRefreshAfter }))
vi.mock('../utils/platformAlert', () => ({
  confirmAsync: vi.fn(async () => true),
  notify: vi.fn(),
}))

vi.mock('../api/client', () => ({
  api: {
    recipes: {
      get: vi.fn().mockResolvedValue({
        id: 'test-id',
        title: 'Pasta Test',
        servings: 4,
        category: 'Cena',
        tags: [],
        images: [],
        originalLanguage: 'es',
        translations: [],
        totalTimeMin: 30,
        ingredients: [
          { name: 'Harina', quantity: 200, unit: 'g' },
          { name: 'Sal', quantity: null, unit: null },
          { name: 'Leche', quantity: 1, unit: 'cup' },
        ],
        steps: [{ text: 'Mezclar todo' }],
        notes: 'Muy rica',
        nutrition: { calories: 210, protein_g: 11, carbs_g: 17.5, fat_g: 22.7 },
      }),
      delete: mockDelete,
    },
    taxonomy: { relations: mockRelations },
    cookSessions: { listByRecipe: mockSessions },
  },
}))

// The detail screen imports useAuth (role-aware Editar); the real provider
// pulls expo-secure-store, which cannot load in jsdom — stub it.
vi.mock('../providers/AuthProvider', () => ({
  useAuth: () => ({
    token: 't',
    userId: 'me-123',
    isLoading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
  getStoredToken: vi.fn().mockResolvedValue('t'),
}))

import RecipeDetailScreen from '../../app/recipe/[id]'

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('RecipeDetailScreen', () => {
  // 2026-10-02 review: deleting only refreshed the recipe lists, so the planner,
  // shopping list and collections kept showing the deleted recipe for 30s.
  it('deleting the recipe refreshes everywhere it showed', async () => {
    wrap(<RecipeDetailScreen />)
    fireEvent.click(await screen.findByTestId('recipe-delete'))
    await waitFor(() => expect(mockDelete).toHaveBeenCalled())
    await waitFor(() => expect(mockRefreshAfter).toHaveBeenCalledWith(expect.anything(), 'recipe'))
  })

  it('"Te puede gustar" names each related recipe by its title, not its id', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const TO = '4f14540b-bbdd-4e36-abba-c156fddefc02'
    mockRelations.mockResolvedValueOnce([
      {
        fromId: 'test-id',
        toId: TO,
        relationType: 'similar',
        createdBy: 'user',
        toTitle: 'Ñoquis',
      },
      {
        fromId: 'test-id',
        toId: TO,
        relationType: 'variation',
        createdBy: 'agent',
        toTitle: 'Ñoquis',
      },
    ])
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Te puede gustar')).toBeInTheDocument()
    const rows = screen.getAllByTestId(`recipe-related-${TO}`)
    expect(rows.map((r) => r.textContent)).toEqual(['SimilarÑoquis›', 'VariaciónÑoquis›'])
    expect(screen.queryByText(/4f14540b/)).toBeNull()
    // Same recipe under two relation types: each row keyed on its own
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/same key/)
    errors.mockRestore()
  })

  it('renders recipe title after load', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Pasta Test')).toBeInTheDocument()
  })

  it('renders category and total time', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText(/Cena/)).toBeInTheDocument()
    expect(await screen.findByText(/30 min/)).toBeInTheDocument()
  })

  it('renders ingredients', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText(/Harina/)).toBeInTheDocument()
    expect(await screen.findByText(/Sal/)).toBeInTheDocument()
  })

  it('shows c/n for null quantity ingredients', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText(/c\/n/)).toBeInTheDocument()
  })

  it('renders steps text', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Mezclar todo')).toBeInTheDocument()
  })

  it('renders notes section', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Muy rica')).toBeInTheDocument()
  })

  it('shows initial servings count', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Porciones:')
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('increments servings when + is pressed', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Porciones:')
    fireEvent.click(screen.getByText('+'))
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it('decrements servings when − is pressed', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Porciones:')
    fireEvent.click(screen.getByText('−'))
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('does not decrement below 1', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Porciones:')
    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByText('−'))
    expect(screen.getAllByText('1').length).toBeGreaterThan(0)
  })

  it('shows unit mode toggles', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Cocina')).toBeInTheDocument()
    expect(screen.getByText('Métrico')).toBeInTheDocument()
    expect(screen.getByText('Imperial')).toBeInTheDocument()
  })

  it('switching to Métrico converts cup to ml', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Cocina')
    fireEvent.click(screen.getByText('Métrico'))
    expect(await screen.findByText(/ml/)).toBeInTheDocument()
  })

  it('one Cocinar button, always in reach, when steps are present', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByTestId('recipe-detail-cook')).toHaveTextContent(/Cocinar/)
    expect(screen.queryByText('Iniciar cocina')).toBeNull()
  })

  it('shows Editar link', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Editar')).toBeInTheDocument()
  })

  it('shows fixed per-serving nutrition alongside the scaled total for the selected servings', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByText('Nutrición por porción')).toBeInTheDocument()
    expect(screen.getByText('Nutrición por cantidad de porciones')).toBeInTheDocument()
    // base servings = 4: per-porción stays 210, cantidad-de-porciones starts at 210*4=840
    expect(screen.getByText('210')).toBeInTheDocument()
    expect(screen.getByText('840')).toBeInTheDocument()
  })

  it('updates only the cantidad-de-porciones total when servings is incremented, not the per-porción figure', async () => {
    wrap(<RecipeDetailScreen />)
    await screen.findByText('Nutrición por porción')
    fireEvent.click(screen.getByText('+'))
    // servings now 5: cantidad-de-porciones total becomes 210*5=1050, per-porción unchanged at 210
    expect(await screen.findByText('1050')).toBeInTheDocument()
    expect(screen.getByText('210')).toBeInTheDocument()
  })

  it('the servings stepper belongs to the recipe tab, not the history tab', async () => {
    wrap(<RecipeDetailScreen />)
    expect(await screen.findByTestId('servings-plus')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('recipe-tab-history'))
    expect(screen.queryByTestId('servings-plus')).toBeNull()
    expect(screen.queryByText('Porciones:')).toBeNull()
    fireEvent.click(screen.getByTestId('recipe-tab-recipe'))
    expect(screen.getByTestId('servings-plus')).toBeInTheDocument()
  })

  // 2026-10-02 review: a failed history load read "Todavía no cocinaste esta receta"
  it('says the history could not load, and retries', async () => {
    mockSessions.mockRejectedValueOnce(new Error('boom')).mockResolvedValue([])
    wrap(<RecipeDetailScreen />)
    fireEvent.click(await screen.findByTestId('recipe-tab-history'))
    expect(await screen.findByText(/No se pudo cargar el historial/)).toBeInTheDocument()
    expect(screen.queryByText('Todavía no cocinaste esta receta.')).toBeNull()
    fireEvent.click(screen.getByTestId('history-retry'))
    expect(await screen.findByText('Todavía no cocinaste esta receta.')).toBeInTheDocument()
  })
})
