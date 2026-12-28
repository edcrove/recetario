import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { mockImport, router, params } = vi.hoisted(() => ({
  mockImport: vi.fn(),
  router: { replace: vi.fn(), push: vi.fn(), back: vi.fn(), canGoBack: () => true },
  params: { current: {} as Record<string, string> },
}))
vi.mock('../api/client', () => ({ api: { recipes: { importUrl: mockImport } } }))
vi.mock('expo-router', () => ({
  useRouter: () => router,
  useLocalSearchParams: () => params.current,
}))

import ImportScreen from '../../app/importar'

function wrap() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ImportScreen />
    </QueryClientProvider>,
  )
}

describe('ImportScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    params.current = {}
  })

  it('from the share sheet it imports right away and opens the recipe', async () => {
    params.current = { text: 'Mirá https://cookpad.com/r/1' }
    mockImport.mockResolvedValue({ id: 'r9' })
    wrap()
    await waitFor(() => expect(mockImport).toHaveBeenCalledWith('https://cookpad.com/r/1'))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/recipe/r9?saved=1'))
  })

  it('by hand: paste, import; a page without a recipe offers the form', async () => {
    mockImport.mockRejectedValue(new Error('API 422: {}'))
    wrap()
    expect(screen.getByTestId('import-submit')).toBeDisabled()
    fireEvent.change(screen.getByTestId('import-url'), { target: { value: 'https://blog.test/r' } })
    fireEvent.click(screen.getByTestId('import-submit'))
    expect(await screen.findByTestId('import-error')).toHaveTextContent('formato estándar')
    fireEvent.click(screen.getByTestId('import-manual'))
    expect(router.replace).toHaveBeenCalledWith('/recipe/new')
  })

  it('a failed fetch says so without offering the form', async () => {
    mockImport.mockRejectedValue(new Error('API 502: {}'))
    params.current = { url: 'https://x.test/r' }
    wrap()
    expect(await screen.findByTestId('import-error')).toHaveTextContent('conexión')
    expect(screen.queryByTestId('import-manual')).toBeNull()
  })
})
