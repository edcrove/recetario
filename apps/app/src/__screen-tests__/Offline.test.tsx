import React from 'react'
import { render, screen, act, waitFor } from '@testing-library/react'
import { onlineManager, useQuery } from '@tanstack/react-query'
import { OfflineBanner } from '../components/OfflineBanner'
import {
  QueryProvider,
  offlineStorage,
  OFFLINE_MAX_AGE_MS,
  QUERY_DEFAULT_OPTIONS,
} from '../providers/QueryProvider'

describe('OfflineBanner', () => {
  afterEach(() => act(() => onlineManager.setOnline(true)))

  it('appears only while there is no connection', () => {
    render(<OfflineBanner />)
    expect(screen.queryByTestId('offline-banner')).toBeNull()
    act(() => onlineManager.setOnline(false))
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Sin conexión')
    act(() => onlineManager.setOnline(true))
    expect(screen.queryByTestId('offline-banner')).toBeNull()
  })
})

function Recipes() {
  const { data } = useQuery({
    queryKey: ['recipes', 'offline-test'],
    queryFn: async () => ['Guiso'],
  })
  return <span>{data?.join(',') ?? '…'}</span>
}

describe('QueryProvider offline cache', () => {
  it('keeps the cache as long as the saved copy', () => {
    expect(QUERY_DEFAULT_OPTIONS.gcTime).toBe(OFFLINE_MAX_AGE_MS)
  })

  it('saves what was loaded to the device so it survives a reload', async () => {
    render(
      <QueryProvider>
        <Recipes />
      </QueryProvider>,
    )
    expect(await screen.findByText('Guiso')).toBeInTheDocument()
    // The persister batches writes (about once a second)
    await waitFor(
      () => expect(window.localStorage.getItem('recetario-offline-cache') ?? '').toContain('Guiso'),
      { timeout: 4000 },
    )
  })

  it('without usable storage it works online only', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(offlineStorage()).toBeUndefined()
    spy.mockRestore()
    expect(offlineStorage()).toBe(window.localStorage)
  })
})
