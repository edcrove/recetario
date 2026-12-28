import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { mockUpdate, mockGet } = vi.hoisted(() => ({ mockUpdate: vi.fn(), mockGet: vi.fn() }))

const original = {
  id: 'edit-id',
  title: 'Receta Original',
  servings: 2,
  category: 'Postre',
  tags: ['dulce'],
  images: [],
  originalLanguage: 'es',
  translations: [],
  notes: 'Muy rica',
  prepTimeMin: 10,
  cookTimeMin: 15,
  difficulty: 'media',
  ingredients: [{ name: 'Azúcar', quantity: 100, unit: 'g' }],
  steps: [{ text: 'Caramelizar' }],
  foodTypeIds: ['550e8400-e29b-41d4-a716-446655440009'],
}

vi.mock('../api/client', () => ({
  api: {
    recipes: {
      get: mockGet,
      update: mockUpdate,
    },
  },
}))

import { useRouter } from 'expo-router'
const { mockRefreshAfter } = vi.hoisted(() => ({ mockRefreshAfter: vi.fn(async () => []) }))
vi.mock('../utils/menuCache', () => ({ refreshAfter: mockRefreshAfter }))

import EditRecipeScreen from '../../app/recipe/[id]/edit'

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('EditRecipeScreen', () => {
  beforeEach(() => {
    mockUpdate.mockReset()
    mockGet.mockReset().mockResolvedValue(original)
  })

  it('leaves the title to the stack header', async () => {
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    expect(screen.queryByText('Editar Receta')).not.toBeInTheDocument()
  })

  it('a missing recipe says so, with a way home and no pointless retry', async () => {
    mockGet.mockReset().mockRejectedValue(new Error('API 404: {}'))
    wrap(<EditRecipeScreen />)
    expect(await screen.findByText(/No encontramos la receta/)).toBeInTheDocument()
    expect(screen.getByTestId('error-home')).toBeInTheDocument()
    expect(screen.queryByTestId('error-retry')).toBeNull()
  })

  it('a failed load blames the connection and retries', async () => {
    mockGet.mockReset().mockRejectedValueOnce(new Error('API 500: {}'))
    wrap(<EditRecipeScreen />)
    expect(await screen.findByText(/No se pudo cargar la receta/)).toBeInTheDocument()
    mockGet.mockResolvedValue(original)
    fireEvent.click(screen.getByTestId('error-retry'))
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2))
  })

  it('shows the stored unit with its Spanish label and keeps it on save', async () => {
    mockGet.mockReset().mockResolvedValue({
      ...original,
      ingredients: [{ name: 'Aceite', quantity: 2, unit: 'tbsp' }],
    })
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Aceite')
    expect(screen.getByTestId('ingredient-unit-0')).toHaveTextContent('cda')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0]?.[1].ingredients[0].unit).toBe('tbsp')
  })

  // 2026-10-02 review: saving only refreshed the recipe lists, so the planner
  // and shopping list kept the old title/ingredients for up to 30s.
  it('saving refreshes everywhere the recipe shows', async () => {
    mockUpdate.mockResolvedValue({})
    mockRefreshAfter.mockClear()
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() => expect(mockRefreshAfter).toHaveBeenCalledWith(expect.anything(), 'recipe'))
  })

  it('sends the food types, including an emptied selection', async () => {
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0]?.[1].foodTypeIds).toEqual([
      '550e8400-e29b-41d4-a716-446655440009',
    ])
  })

  it('goes back after saving when there is history', async () => {
    const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn(), canGoBack: () => true }
    vi.mocked(useRouter).mockReturnValue(router as never)
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('opens the recipe with a saved notice when there is no history', async () => {
    const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn(), canGoBack: () => false }
    vi.mocked(useRouter).mockReturnValue(router as never)
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/recipe/test-recipe-id?saved=1'),
    )
  })

  it('loads and resends the stored diet tags', async () => {
    mockGet.mockReset().mockResolvedValue({ ...original, dietaryTags: ['vegetariano'] })
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0]?.[1].dietaryTags).toEqual(['vegetariano'])
  })

  describe('data the form does not show', () => {
    const ingredients = [
      { name: 'Harina', quantity: 200, unit: 'g', group: 'Masa', note: 'tamizada' },
      { name: 'Queso', quantity: 100, unit: 'g', group: 'Relleno', note: 'sin sal' },
    ]
    const steps = [
      { text: 'Hornear', durationSeconds: 1500, ovenTempC: 200 },
      { text: 'Reposar', durationSeconds: 600 },
    ]
    async function saveAfter(edit: () => void) {
      mockGet.mockReset().mockResolvedValue({ ...original, ingredients, steps })
      mockUpdate.mockResolvedValue({})
      wrap(<EditRecipeScreen />)
      await screen.findByDisplayValue('Harina')
      edit()
      fireEvent.click(screen.getByText('Guardar Cambios'))
      await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
      return mockUpdate.mock.calls[0]?.[1]
    }

    it('is kept on an untouched save', async () => {
      const payload = await saveAfter(() => {})
      expect(payload.ingredients).toEqual(ingredients)
      expect(payload.steps).toEqual(steps)
    })

    it('stays with its own row after removing the first one', async () => {
      const payload = await saveAfter(() => {
        fireEvent.click(screen.getByTestId('ingredient-remove-0'))
        fireEvent.click(screen.getAllByText('✕')[0]!)
      })
      expect(payload.ingredients).toEqual([ingredients[1]])
      expect(payload.steps).toEqual([steps[1]])
    })

    it('survives typing in the row', async () => {
      const payload = await saveAfter(() => {
        fireEvent.change(screen.getByDisplayValue('Harina'), { target: { value: 'Harina 000' } })
        fireEvent.change(screen.getByDisplayValue('Hornear'), { target: { value: 'Hornear bien' } })
      })
      expect(payload.ingredients[0]).toEqual({ ...ingredients[0], name: 'Harina 000' })
      expect(payload.steps[0]).toEqual({ ...steps[0], text: 'Hornear bien' })
    })

    it('goes away when the row is emptied and used for something else', async () => {
      const payload = await saveAfter(() => {
        for (const [from, to] of [
          ['Harina', 'Agua'],
          ['Hornear', 'Mezclar'],
        ]) {
          const input = screen.getByDisplayValue(from!)
          fireEvent.change(input, { target: { value: '' } })
          fireEvent.change(input, { target: { value: to } })
        }
      })
      expect(payload.ingredients[0]).toEqual({
        name: 'Agua',
        quantity: 200,
        unit: 'g',
        group: 'Masa',
      })
      expect(payload.steps[0]).toEqual({ text: 'Mezclar' })
    })
  })

  it('shows the API error under the form', async () => {
    mockUpdate.mockRejectedValue(new Error('Servidor caído'))
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))
    expect(await screen.findByText('Servidor caído')).toBeInTheDocument()
  })

  it('populates title from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('Receta Original')).toBeInTheDocument()
  })

  it('populates servings from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('2')).toBeInTheDocument()
  })

  it('populates ingredient name from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('Azúcar')).toBeInTheDocument()
  })

  it('populates ingredient quantity from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('100')).toBeInTheDocument()
  })

  it('populates step text from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('Caramelizar')).toBeInTheDocument()
  })

  it('populates notes from loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('Muy rica')).toBeInTheDocument()
  })

  it('shows Guardar Cambios button', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByText('Guardar Cambios')).toBeInTheDocument()
  })

  it('calls api.recipes.update with correct id on submit', async () => {
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    fireEvent.click(screen.getByText('Guardar Cambios'))

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        'test-recipe-id',
        expect.objectContaining({ title: 'Receta Original' }),
      ),
    )
  })

  it('user can change title and submit updated value', async () => {
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)

    const titleInput = await screen.findByDisplayValue('Receta Original')
    fireEvent.change(titleInput, { target: { value: 'Receta Editada' } })
    fireEvent.click(screen.getByText('Guardar Cambios'))

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        'test-recipe-id',
        expect.objectContaining({ title: 'Receta Editada' }),
      ),
    )
  })

  it('shows all category buttons after load', async () => {
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')
    expect(screen.getByText('Postre')).toBeInTheDocument()
    expect(screen.getByText('Cena')).toBeInTheDocument()
  })

  it('populates times and difficulty from the loaded recipe', async () => {
    wrap(<EditRecipeScreen />)
    expect(await screen.findByDisplayValue('10')).toBeInTheDocument()
    expect(screen.getByDisplayValue('15')).toBeInTheDocument()
  })

  it('clearing time + difficulty sends explicit null so the update unsets them', async () => {
    mockUpdate.mockResolvedValue({})
    wrap(<EditRecipeScreen />)
    await screen.findByDisplayValue('Receta Original')

    // Deselect the pre-selected difficulty and blank both time inputs.
    fireEvent.click(screen.getByTestId('difficulty-chip-media'))
    fireEvent.change(screen.getByTestId('recipe-prep-time'), { target: { value: '' } })
    fireEvent.change(screen.getByTestId('recipe-cook-time'), { target: { value: '' } })
    fireEvent.click(screen.getByText('Guardar Cambios'))

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    const payload = mockUpdate.mock.calls[0]?.[1]
    expect(payload.difficulty).toBeNull()
    expect(payload.prepTimeMin).toBeNull()
    expect(payload.cookTimeMin).toBeNull()
    expect(payload.totalTimeMin).toBeNull()
  })
})
