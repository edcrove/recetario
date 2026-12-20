import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import type { ReactNode } from 'react'

/** A week: the cached recipes and week menu stay readable offline that long. */
export const OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export const QUERY_DEFAULT_OPTIONS = {
  staleTime: 30_000,
  retry: 1,
  // Kept at least as long as the persisted copy, or it would be dropped early
  gcTime: OFFLINE_MAX_AGE_MS,
} as const

// Exported so AuthProvider can drop every cached query when the session changes.
export const queryClient = new QueryClient({
  defaultOptions: { queries: QUERY_DEFAULT_OPTIONS },
})

/** The browser's storage when there is one (the installed web app); native keeps memory only. */
export function offlineStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined
  } catch {
    // Storage disabled (private mode, policy): work online only
    return undefined
  }
}

const storage = offlineStorage()
const persister = storage
  ? createSyncStoragePersister({ storage, key: 'recetario-offline-cache' })
  : undefined

/**
 * Recipes, the week menu and the shopping list survive a reload without
 * signal (kitchens and supermarkets): the cache is saved to the device and
 * restored on start. Signing out clears it (AuthProvider calls clear()).
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  if (!persister) return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: OFFLINE_MAX_AGE_MS, buster: 'v1' }}
      // The saved copy is only a stand-in: once restored, refetch everything
      // (when online) so a reload never shows yesterday's data as fresh
      onSuccess={() => void queryClient.invalidateQueries()}
    >
      {children}
    </PersistQueryClientProvider>
  )
}
