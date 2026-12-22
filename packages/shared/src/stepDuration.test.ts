import { describe, it, expect } from 'vitest'
import { parseStepDurationSeconds } from './stepDuration.js'

describe('parseStepDurationSeconds', () => {
  // DoD fixtures.
  it('parses "40 min" to 2400 seconds', () => {
    expect(parseStepDurationSeconds('Cocinar 40 min a fuego medio')).toBe(2400)
  })
  it('parses "1 hora y media" to 5400 seconds', () => {
    expect(parseStepDurationSeconds('Dejar reposar 1 hora y media')).toBe(5400)
  })
  it('returns null for "hasta dorar"', () => {
    expect(parseStepDurationSeconds('Freír hasta dorar')).toBeNull()
  })

  it('parses Spanish minute variants', () => {
    expect(parseStepDurationSeconds('30 minutos')).toBe(1800)
    expect(parseStepDurationSeconds('5 minuto')).toBe(300)
  })
  it('parses English units', () => {
    expect(parseStepDurationSeconds('bake for 20 minutes')).toBe(1200)
    expect(parseStepDurationSeconds('rest 2 hours')).toBe(7200)
    expect(parseStepDurationSeconds('wait 90 seconds')).toBe(90)
  })
  it('parses Spanish seconds', () => {
    expect(parseStepDurationSeconds('batir 90 segundos')).toBe(90)
    expect(parseStepDurationSeconds('esperar 30 seg')).toBe(30)
  })
  it('sums multiple unit tokens', () => {
    expect(parseStepDurationSeconds('cocinar 1 h 30 min')).toBe(5400)
    expect(parseStepDurationSeconds('1 hora 15 minutos')).toBe(4500)
  })
  it('uses the upper bound of a range', () => {
    expect(parseStepDurationSeconds('freír 3-4 minutos por lado')).toBe(240)
    expect(parseStepDurationSeconds('hornear 20 a 25 minutos')).toBe(1500)
  })
  it('handles "media hora" (standalone half)', () => {
    expect(parseStepDurationSeconds('reposar media hora')).toBe(1800)
  })
  it('handles decimals with comma or dot', () => {
    expect(parseStepDurationSeconds('1.5 min')).toBe(90)
    expect(parseStepDurationSeconds('1,5 min')).toBe(90)
  })
  it('ignores temperatures and non-time numbers', () => {
    expect(parseStepDurationSeconds('Hornear a 200°C hasta dorar')).toBeNull()
    expect(parseStepDurationSeconds('Repetir 3 veces')).toBeNull()
    expect(parseStepDurationSeconds('Cortar en 4 partes')).toBeNull()
  })
  it('combines a temperature and a real duration correctly', () => {
    expect(parseStepDurationSeconds('Hornear a 200°C por 20 minutos')).toBe(1200)
  })
  it('returns null for text with no numbers or units', () => {
    expect(parseStepDurationSeconds('Salpimentar al gusto')).toBeNull()
  })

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
    expect(parseStepDurationSeconds(text)).toBe(seconds)
  })

  it.each([
    'Mezclar la harina con 2 huevos.',
    'Precalentar el horno a 180 grados.',
    'Servir caliente.',
    'Agregar 200 g de manteca',
    'Cocinar 0 minutos',
  ])('no time in %s', (text) => {
    expect(parseStepDurationSeconds(text)).toBeNull()
  })

  it('reads the first time when a step names several', () => {
    expect(parseStepDurationSeconds('Hornear 20 minutos y girar a los 10 minutos')).toBe(1200)
    expect(parseStepDurationSeconds('Hervir 5 min, después 2 horas de reposo')).toBe(300)
  })
  it('stays fast on a huge run of digits or spaces', () => {
    const start = performance.now()
    parseStepDurationSeconds('9'.repeat(100_000))
    parseStepDurationSeconds(`9${' '.repeat(100_000)}`)
    parseStepDurationSeconds('1 a '.repeat(25_000))
    expect(performance.now() - start).toBeLessThan(500)
  })
})
