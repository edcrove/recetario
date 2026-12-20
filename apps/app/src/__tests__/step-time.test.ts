import { describe, it, expect } from 'vitest'
import { timeInText, stepTimerSeconds } from '../utils/stepTime'

describe('timeInText', () => {
  it.each([
    ['Hornear 25 minutos hasta dorar.', 1500],
    ['Cocinar 10 a 15 min, revolviendo.', 900],
    ['Hervir 8-10 minutos', 600],
    ['Dejar levar 1 hora y media', 5400],
    ['Reposar media hora en la heladera', 1800],
    ['Marinar 2 hs', 7200],
    ['Batir 30 segundos', 30],
    ['Cocinar un minuto más', 60],
    ['Hornear 1,5 horas', 5400],
    ['Freír tres minutos por lado', 180],
    ['Hornear 1 h 30 min', 5400],
    ['Hornear 1h30', 5400],
    ['Cocinar 1 hora 15 minutos', 4500],
    ['Cocinar 1 hora y 15 minutos', 4500],
    ['Hornear una hora y cuarto', 4500],
    ['Hornear 1 hora a 2 horas', 7200],
    ['Hervir 2 minutos 30 segundos', 150],
    ['Hornear 1 h a 180 grados', 3600],
  ])('%s → %i s', (text, seconds) => {
    expect(timeInText(text)).toBe(seconds)
  })

  it.each([
    'Mezclar la harina con 2 huevos.',
    'Precalentar el horno a 180 grados.',
    'Servir caliente.',
    'Agregar 200 g de manteca',
    'Cocinar 0 minutos',
  ])('no time in %s', (text) => {
    expect(timeInText(text)).toBeNull()
  })
})

describe('stepTimerSeconds', () => {
  it('prefers the explicit duration', () => {
    expect(stepTimerSeconds({ text: 'Hornear 25 minutos', durationSeconds: 600 })).toBe(600)
  })
  it('falls back to the time in the text', () => {
    expect(stepTimerSeconds({ text: 'Hornear 25 minutos' })).toBe(1500)
    expect(stepTimerSeconds({ text: 'Servir', durationSeconds: null })).toBeNull()
  })
})
