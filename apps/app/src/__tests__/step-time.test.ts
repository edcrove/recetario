import { describe, it, expect } from 'vitest'
import { stepTimerSeconds } from '../utils/stepTime'

describe('stepTimerSeconds', () => {
  it('prefers the explicit duration', () => {
    expect(stepTimerSeconds({ text: 'Hornear 25 minutos', durationSeconds: 600 })).toBe(600)
  })
  it('falls back to the time in the text', () => {
    expect(stepTimerSeconds({ text: 'Hornear 25 minutos' })).toBe(1500)
    expect(stepTimerSeconds({ text: 'Servir', durationSeconds: null })).toBeNull()
  })
})
