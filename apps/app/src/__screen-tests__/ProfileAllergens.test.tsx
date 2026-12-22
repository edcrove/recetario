import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { mockGetProfile, mockUpdateProfile, mockNotify, mockExport, mockDownload } = vi.hoisted(
  () => ({
    mockExport: vi.fn(async () => ({ format: 'recetario-export/1' })),
    mockDownload: vi.fn(async () => {}),
    mockGetProfile: vi.fn(),
    mockUpdateProfile: vi.fn(),
    mockNotify: vi.fn(),
  }),
)
vi.mock('../utils/platformAlert', () => ({
  confirmAsync: vi.fn(async () => true),
  notify: mockNotify,
}))

vi.mock('../utils/downloadJson', () => ({ downloadJson: mockDownload }))
vi.mock('../api/client', () => ({
  api: {
    exportData: mockExport,
    auth: {
      me: vi.fn().mockResolvedValue({ id: 'u1', email: 'a@b.c', displayName: 'Ana' }),
      getProfile: mockGetProfile,
      updateProfile: mockUpdateProfile,
      updateMe: vi.fn(),
    },
  },
}))
vi.mock('../providers/AuthProvider', () => ({
  useAuth: () => ({ token: 't', userId: 'u1', isLoading: false, signOut: vi.fn() }),
}))

import ProfileScreen from '../../app/profile/index'

function wrap(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <ProfileScreen />
    </QueryClientProvider>,
  )
}

describe('Profile data export', () => {
  beforeEach(() => {
    mockGetProfile.mockReset().mockResolvedValue({
      preferredServings: 2,
      dietaryRestrictions: [],
      allergens: [],
      goals: [],
      timezone: null,
      nutritionTargets: null,
    })
  })
  it('downloads a dated copy of the export', async () => {
    wrap()
    fireEvent.click(await screen.findByTestId('profile-export'))
    await waitFor(() =>
      expect(mockDownload).toHaveBeenCalledWith(
        expect.stringMatching(/^recetario-\d{4}-\d{2}-\d{2}\.json$/),
        {
          format: 'recetario-export/1',
        },
      ),
    )
  })
  it('says so when the export fails', async () => {
    mockExport.mockRejectedValueOnce(new Error('API 500: {}'))
    wrap()
    fireEvent.click(await screen.findByTestId('profile-export'))
    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith('No se pudo descargar la copia', expect.any(String)),
    )
  })
})

describe('Profile allergen picker', () => {
  beforeEach(() => {
    mockUpdateProfile.mockReset().mockResolvedValue({})
    mockGetProfile.mockReset().mockResolvedValue({
      preferredServings: 2,
      dietaryRestrictions: [],
      allergens: ['leche', 'kiwi'],
      goals: [],
      timezone: null,
      nutritionTargets: null,
    })
  })

  it('shows all 14 allergens with Spanish labels and marks the saved ones', async () => {
    wrap()
    expect(await screen.findByTestId('allergen-chip-frutos_secos')).toHaveTextContent(
      'Frutos secos',
    )
    expect(screen.getByTestId('allergen-chip-gluten')).toHaveTextContent('Gluten (TACC)')
    expect(screen.getAllByTestId(/^allergen-chip-/)).toHaveLength(14)
  })

  it('adds an allergen, sending only enum keys', async () => {
    wrap()
    fireEvent.click(await screen.findByTestId('allergen-chip-mani'))
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled())
    expect(mockUpdateProfile.mock.calls[0]?.[0]).toEqual({ allergens: ['leche', 'mani'] })
  })

  it('removes a saved allergen', async () => {
    wrap()
    await screen.findByTestId('allergen-chip-leche')
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('allergen-chip-leche'))
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalled())
    expect(mockUpdateProfile.mock.calls[0]?.[0]).toEqual({ allergens: [] })
  })

  // Auditar 2026-10-03: each tap built its list from the last refetch, so a
  // second quick tap overwrote the first (huevo + leche saved only leche).
  it('a stale profile refetch landing between taps does not drop an allergen', async () => {
    // A tiny fake server: updates persist, reads return what was stored
    const stored = {
      preferredServings: 2,
      dietaryRestrictions: [],
      allergens: ['leche'],
      goals: [],
      timezone: null,
      nutritionTargets: null,
    }
    mockGetProfile.mockReset().mockImplementation(async () => ({ ...stored }))
    mockUpdateProfile.mockReset().mockImplementation(async (patch: object) => {
      Object.assign(stored, patch)
      return { ...stored }
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    wrap(client)
    await screen.findByTestId('allergen-chip-huevo')
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalledTimes(1))
    // A background refetch starts now and answers late, with what was stored then
    let answerLate!: () => void
    mockGetProfile.mockImplementationOnce(() => {
      const snapshot = { ...stored }
      return new Promise((r) => (answerLate = () => r(snapshot)))
    })
    void client.invalidateQueries({ queryKey: ['profile'] })
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByTestId('allergen-chip-huevo'))
    answerLate()
    await waitFor(() => expect(client.isFetching()).toBe(0))
    fireEvent.click(screen.getByTestId('allergen-chip-mani'))
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(2))
    expect(mockUpdateProfile.mock.calls[1]?.[0]).toEqual({ allergens: ['leche', 'huevo', 'mani'] })
    await waitFor(() => expect(stored.allergens).toEqual(['leche', 'huevo', 'mani']))
  })

  it('two quick taps save both allergens, one request after the other', async () => {
    let finishFirst: (v: unknown) => void = () => {}
    mockUpdateProfile.mockImplementationOnce(() => new Promise((r) => (finishFirst = r)))
    wrap()
    await screen.findByTestId('allergen-chip-huevo')
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('allergen-chip-huevo'))
    fireEvent.click(screen.getByTestId('allergen-chip-mani'))
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(1))
    expect(mockUpdateProfile.mock.calls[0]?.[0]).toEqual({ allergens: ['leche', 'huevo'] })
    finishFirst({})
    await waitFor(() => expect(mockUpdateProfile).toHaveBeenCalledTimes(2))
    expect(mockUpdateProfile.mock.calls[1]?.[0]).toEqual({ allergens: ['leche', 'huevo', 'mani'] })
  })

  it('a failed save says so and reloads what was really saved', async () => {
    mockUpdateProfile.mockRejectedValueOnce(new Error('API 500: {"error":"boom"}'))
    wrap()
    await screen.findByTestId('allergen-chip-mani')
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByTestId('allergen-chip-mani'))
    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith('No se pudo guardar el perfil', expect.any(String)),
    )
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalledTimes(2))
  })
})
