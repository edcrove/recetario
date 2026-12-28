import { describe, it, expect } from 'vitest'
import { recipeCover, recipePhoto } from '../utils/recipeCover'
import { withFirstImage } from '../utils/recipeForm'

describe('recipeCover', () => {
  it('picks an emoji and tone by category, accents and case aside', () => {
    expect(recipeCover('Postre')).toEqual({ emoji: '🍰', tone: 3 })
    expect(recipeCover(' CENA ')).toEqual({ emoji: '🍝', tone: 1 })
  })
  it('falls back for custom or missing categories', () => {
    expect(recipeCover('Comida de olla')).toEqual({ emoji: '🍳', tone: 0 })
    expect(recipeCover(undefined)).toEqual({ emoji: '🍳', tone: 0 })
  })
})

describe('recipePhoto', () => {
  it('uses the first https link only', () => {
    expect(recipePhoto(['https://x.test/a.jpg', 'https://x.test/b.jpg'])).toBe(
      'https://x.test/a.jpg',
    )
    expect(recipePhoto(['http://x.test/a.jpg'])).toBeNull()
    expect(recipePhoto([])).toBeNull()
    expect(recipePhoto(undefined)).toBeNull()
  })
})

describe('withFirstImage', () => {
  it('replaces the first photo and keeps the rest', () => {
    expect(withFirstImage(['a', 'b'], ' c ')).toEqual(['c', 'b'])
  })
  it('a blank link removes the first photo', () => {
    expect(withFirstImage(['a', 'b'], '  ')).toEqual(['b'])
    expect(withFirstImage([], '')).toEqual([])
  })
})
