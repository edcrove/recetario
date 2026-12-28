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

  it.each([
    ['Hornear 1 hora, 30 minutos', 5400],
    ['Hornear 1 hora, 30 minutos a 180 grados.', 5400],
    ['Hornear 1 hora, y 30 minutos', 5400],
    ['Hornear 1h, 30 min hasta dorar', 5400],
    ['Hornear una hora, treinta minutos', 5400],
    ['Hornear una hora y treinta y cinco minutos', 5700],
    ['Bake for 1 hour, 30 minutes', 5400],
    ['Bake for 1 hour and 30 minutes', 5400],
    ['Hervir 2 minutos, 30 segundos', 150],
    ['Sacar 1 hora y 30 minutos antes de servir', 5400],
    ['Reposar 1 hora y 30 minutos más', 5400],
    ['Hornear 1 hora, 30 minutos más o menos', 5400],
    ['Hervir dos minutos y medio', 150],
  ])('one time written in two parts: %s → %i s', (text, seconds) => {
    expect(parseStepDurationSeconds(text)).toBe(seconds)
  })

  it.each([
    ['Hornear cuarenta y cinco minutos', 2700],
    ['Cuarenta y Cinco minutos de horno', 2700],
    ['Hornear cuarenta minutos', 2400],
    ['Hornear treinta y un minutos', 1860],
    ['Hornear cincuenta y cinco minutos', 3300],
    ['Hervir doce minutos', 720],
    ['Hervir dieciséis minutos', 960],
    ['Hervir dieciseis minutos', 960],
    ['Hornear veinticinco minutos', 1500],
    ['Hornear veintidós minutos', 1320],
    ['Hornear noventa minutos', 5400],
    ['Hornear ciento veinte minutos', 7200],
    ['Hornear treinta y cinco a cuarenta y cinco minutos', 2700],
    ['Marinar seis horas', 21600],
  ])('numbers in words: %s → %i s', (text, seconds) => {
    expect(parseStepDurationSeconds(text)).toBe(seconds)
  })

  it.each([
    ['Hornear 1 hora, 10 minutos antes de terminar agregar el queso', 3600],
    ['Hornear 1 hora, 15 minutos de reposo y servir', 3600],
    ['Hornear 1 hora, 10 minutos después retirar', 3600],
    ['Hornear 1 hora, 30 minutos más si hace falta', 3600],
    ['Hornear 1 hora, luego 30 minutos sin tapa', 3600],
    ['Cocinar 1 hora tapado, 30 minutos destapado', 3600],
    ['Cocinar 1 hora, 30 minutos por lado', 3600],
    ['Hornear 1 hora, 90 minutos si es grande', 3600],
    ['Hornear 1 hora. 30 minutos en la heladera', 3600],
    ['Cocinar 20 minutos, 10 minutos por lado', 1200],
    ['Hervir 5 minutos, 2 horas de heladera', 300],
  ])('two different times are not added: %s → %i s', (text, seconds) => {
    expect(parseStepDurationSeconds(text)).toBe(seconds)
  })

  it('stays fast on a huge run of digits or spaces', () => {
    const start = performance.now()
    parseStepDurationSeconds('9'.repeat(100_000))
    parseStepDurationSeconds(`9${' '.repeat(100_000)}`)
    parseStepDurationSeconds('1 a '.repeat(25_000))
    parseStepDurationSeconds('cuarenta y '.repeat(25_000))
    parseStepDurationSeconds('ciento '.repeat(25_000))
    parseStepDurationSeconds(`1 hora${', '.repeat(50_000)}`)
    expect(performance.now() - start).toBeLessThan(500)
  })
})
