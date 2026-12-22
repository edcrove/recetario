import { describe, it, expect } from 'vitest'
import { loadErrorInfo } from '../utils/loadError'

describe('loadErrorInfo', () => {
  it('a missing or private item says so and offers no retry', () => {
    for (const status of [404, 403]) {
      const info = loadErrorInfo(new Error(`API ${status}: {}`), 'la receta')
      expect(info.canRetry).toBe(false)
      expect(info.message).toMatch(/^No encontramos la receta/)
    }
  })
  it('anything else blames the connection and offers a retry', () => {
    expect(loadErrorInfo(new Error('API 500: {}'), 'la receta')).toEqual({
      message: 'No se pudo cargar la receta. Revisá tu conexión y probá de nuevo.',
      canRetry: true,
    })
    expect(loadErrorInfo('Failed to fetch', 'la receta').canRetry).toBe(true)
  })
})
