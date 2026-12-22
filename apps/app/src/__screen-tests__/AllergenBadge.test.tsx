import React from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { mockGetProfile, mockHouseholds } = vi.hoisted(() => ({
  mockGetProfile: vi.fn(),
  mockHouseholds: vi.fn(),
}))

vi.mock('../api/client', () => ({
  api: { auth: { getProfile: mockGetProfile }, households: { mine: mockHouseholds } },
}))
vi.mock('../providers/AuthProvider', () => ({ useAuth: () => ({ token: 't', userId: 'me' }) }))

import { AllergenBadge } from '../components/AllergenBadge'

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const recipeWithMilk = {
  ingredients: [{ name: 'Leche', quantity: 1, unit: 'cup' as const }],
  dietaryTags: [],
}

describe('AllergenBadge', () => {
  beforeEach(() => {
    mockGetProfile.mockReset()
    mockHouseholds.mockReset().mockResolvedValue([])
  })

  it('with labels on, a failed household load says allergies are unchecked', async () => {
    mockGetProfile.mockResolvedValue({ allergens: [], dietaryRestrictions: [] })
    mockHouseholds.mockReset().mockRejectedValue(new Error('API 500: {}'))
    wrap(<AllergenBadge recipe={recipeWithMilk} showLabel />)
    expect(await screen.findByTestId('allergen-badge-unchecked')).toHaveTextContent(
      'Alergias del hogar sin revisar',
    )
  })

  it('with a failed household load it keeps the conflicts it already knows', async () => {
    mockGetProfile.mockResolvedValue({ allergens: ['leche'], dietaryRestrictions: [] })
    mockHouseholds.mockReset().mockRejectedValue(new Error('API 500: {}'))
    wrap(<AllergenBadge recipe={recipeWithMilk} showLabel />)
    expect(await screen.findByTestId('allergen-badge-unchecked')).toHaveTextContent(
      'Leche y lácteos · Alergias del hogar sin revisar',
    )
  })

  it('renders nothing when there is no conflict', async () => {
    mockGetProfile.mockResolvedValue({ allergens: [], dietaryRestrictions: [] })
    wrap(<AllergenBadge recipe={recipeWithMilk} />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByTestId('allergen-badge')).not.toBeInTheDocument()
  })

  it('renders the badge when an allergen matches an ingredient', async () => {
    mockGetProfile.mockResolvedValue({ allergens: ['leche'], dietaryRestrictions: [] })
    wrap(<AllergenBadge recipe={recipeWithMilk} />)
    expect(await screen.findByTestId('allergen-badge')).toBeInTheDocument()
  })

  it('renders the badge when a dietary restriction is unmet', async () => {
    mockGetProfile.mockResolvedValue({ allergens: [], dietaryRestrictions: ['vegano'] })
    wrap(<AllergenBadge recipe={recipeWithMilk} />)
    expect(await screen.findByTestId('allergen-badge')).toBeInTheDocument()
  })
})
