import { describe, it, expect } from 'vitest'
import { sharedLink, importErrorMessage } from '../utils/sharedLink'

describe('sharedLink', () => {
  it('takes the url param first', () => {
    expect(sharedLink({ url: 'https://a.test/r', text: 'https://b.test' })).toBe('https://a.test/r')
  })
  it('finds a link inside the shared text, without trailing punctuation', () => {
    expect(sharedLink({ text: 'Mirá esta receta https://cookpad.com/r/1). ¡Está buena!' })).toBe(
      'https://cookpad.com/r/1',
    )
    expect(sharedLink({ title: 'https://t.test/x' })).toBe('https://t.test/x')
  })
  it('ignores non-https and empty shares', () => {
    expect(sharedLink({ text: 'http://inseguro.test' })).toBe('')
    expect(sharedLink({})).toBe('')
  })
})

describe('importErrorMessage', () => {
  it('no structured recipe points to the agent or manual entry', () => {
    expect(importErrorMessage(new Error('API 422: {}'))).toEqual({
      message: expect.stringMatching(/formato estándar/),
      noRecipe: true,
    })
  })
  it('a bad link and a failed fetch say so', () => {
    expect(importErrorMessage(new Error('API 400: {}')).message).toMatch(/https/)
    expect(importErrorMessage('Network down').message).toMatch(/conexión/)
  })
})
