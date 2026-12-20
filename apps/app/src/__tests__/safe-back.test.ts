import { describe, it, expect, vi } from 'vitest'
import { safeBack } from '../utils/safeBack'

describe('safeBack', () => {
  it('goes back when there is history', () => {
    const r = { canGoBack: () => true, back: vi.fn(), replace: vi.fn() }
    safeBack(r, '/menu')
    expect(r.back).toHaveBeenCalled()
    expect(r.replace).not.toHaveBeenCalled()
  })
  it('goes to the fallback when there is none', () => {
    const r = { canGoBack: () => false, back: vi.fn(), replace: vi.fn() }
    safeBack(r, '/menu')
    expect(r.replace).toHaveBeenCalledWith('/menu')
    expect(r.back).not.toHaveBeenCalled()
  })
})
