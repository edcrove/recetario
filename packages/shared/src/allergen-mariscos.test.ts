import { describe, it, expect } from 'vitest'
import { ingredientHasAllergen, normalizeAllergens, toAllergenKeys } from './allergen'

describe('"mariscos" covers crustaceans and molluscs', () => {
  it.each(['mejillones', 'calamares', 'almejas', 'pulpo', 'langostinos', 'camarones'])(
    'warns for %s',
    (ingredient) => {
      expect(ingredientHasAllergen(ingredient, 'mariscos')).toBe(true)
      expect(ingredientHasAllergen(ingredient, 'Marisco')).toBe(true)
    },
  )
  it('does not warn for fish or vegetables', () => {
    expect(ingredientHasAllergen('merluza', 'mariscos')).toBe(false)
    expect(ingredientHasAllergen('zapallo', 'mariscos')).toBe(false)
  })
  it('a profile saved with "mariscos" keeps both allergens', () => {
    expect(normalizeAllergens(['Mariscos', 'lácteos'])).toEqual(['crustaceos', 'moluscos', 'leche'])
    expect(toAllergenKeys('maní')).toEqual(['mani'])
    expect(toAllergenKeys('algo raro')).toEqual([])
  })
})
